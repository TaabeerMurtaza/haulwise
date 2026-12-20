"""Build a ranked trip plan and a corridor heatmap.

The planner geocodes places, fetches routes, samples weather at each checkpoint
ETA, classifies risk, and returns JSON-ready payloads. Expected failures raise
PlanError so the HTTP views can return a JSON error body.
"""

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from apps.risk.aggregate import CheckpointRisk, rank_routes, summarize_route
from apps.risk.classify import (
    apply_load_rules,
    checkpoint_risk,
    classify_rain,
    classify_snow,
    classify_wind,
)
from apps.routing.directions import DirectionsError, RawRoute, fetch_routes
from apps.routing.geocode import GeocodeError, Place, geocode
from apps.routing.geometry import (
    Coord,
    corridor_grid,
    elapsed_seconds_at_miles,
    haversine_miles,
    sample_checkpoints,
)
from apps.weather.client import fetch_hourly
from apps.weather.horizon import (
    DEPARTURE_LIMIT_MESSAGE,
    FORECAST_LIMIT_MESSAGE,
    arrival_limit,
    departure_limit,
    forecast_days_for,
)
from apps.weather.interpolate import hours_between, weather_at
from apps.weather.timezone import timezone_name

ROUTE_LABELS = ["Route A", "Route B", "Route C"]
SAME_CITY_MESSAGE = "Origin and destination must be different places."
SAME_CITY_FIELDS = {"destination": "must be different from origin"}
SAME_CITY_MILES = 0.5


class PlanError(Exception):
    def __init__(self, message: str, status: int, fields: dict | None = None):
        super().__init__(message)
        self.message = message
        self.status = status
        self.fields = fields or {}


def resolve_place(value) -> Place:
    if isinstance(value, dict):
        try:
            lat = float(value["lat"])
            lon = float(value["lon"])
        except (KeyError, TypeError, ValueError) as exc:
            raise PlanError("Invalid coordinates", 400, {"location": "lat and lon are required"}) from exc
        label = str(value.get("label") or f"{lat:.4f}, {lon:.4f}")
        return Place(label=label, lon=lon, lat=lat)
    if isinstance(value, str) and value.strip():
        try:
            return geocode(value.strip())
        except GeocodeError as exc:
            raise PlanError(str(exc), 404) from exc
        except Exception as exc:
            raise PlanError("Geocoding service failed", 502) from exc
    raise PlanError("Origin and destination are required", 400, {"location": "required"})


def current_time() -> datetime:
    return datetime.now(timezone.utc)


def _parse_departure(value: str, tz_name: str) -> datetime:
    try:
        parsed = datetime.fromisoformat(value)
    except (TypeError, ValueError) as exc:
        raise PlanError("Invalid departure time", 400, {"departure_at": "must be ISO-8601"}) from exc
    zone = ZoneInfo(tz_name)
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=zone)
    return parsed.astimezone(zone)


def validate_plan_payload(payload: dict) -> dict:
    fields: dict[str, str] = {}
    if not payload.get("origin"):
        fields["origin"] = "required"
    if not payload.get("destination"):
        fields["destination"] = "required"
    if not payload.get("departure_at"):
        fields["departure_at"] = "required"
    try:
        load = float(payload.get("load_weight_lb"))
        if load <= 0:
            fields["load_weight_lb"] = "must be greater than 0"
    except (TypeError, ValueError):
        fields["load_weight_lb"] = "must be a number greater than 0"
        load = 0
    interval = payload.get("sample_interval_miles")
    if interval not in (10, 25, 50):
        fields["sample_interval_miles"] = "must be 10, 25, or 50"
    if fields:
        raise PlanError("Validation failed", 400, fields)
    return {
        "origin": payload["origin"],
        "destination": payload["destination"],
        "departure_at": payload["departure_at"],
        "load_weight_lb": load,
        "sample_interval_miles": int(interval),
    }


def _risk_drivers(wind_mph: float, rain_in_hr: float, snow_in_hr: float, load_lb: float) -> list[str]:
    """Return every hazard whose class equals the checkpoint's worst class."""
    wind_class = apply_load_rules(classify_wind(wind_mph), wind_mph, load_lb)
    rain_class = classify_rain(rain_in_hr)
    snow_class = classify_snow(snow_in_hr)
    worst = checkpoint_risk(wind_mph, rain_in_hr, snow_in_hr, load_lb)
    drivers = []
    if wind_class == worst:
        drivers.append("wind")
    if rain_class == worst:
        drivers.append("rain")
    if snow_class == worst:
        drivers.append("snow")
    return drivers


def _place_payload(place: Place, tz_name: str) -> dict:
    return {
        "label": place.label,
        "lat": place.lat,
        "lon": place.lon,
        "timezone": tz_name,
    }


def _same_place(origin: Place, destination: Place) -> bool:
    origin_coord = (origin.lon, origin.lat)
    destination_coord = (destination.lon, destination.lat)
    if origin_coord == destination_coord:
        return True
    return haversine_miles(origin_coord, destination_coord) < SAME_CITY_MILES


def _raise_same_city() -> None:
    raise PlanError(SAME_CITY_MESSAGE, 400, SAME_CITY_FIELDS)


def build_plan(payload: dict) -> dict:
    data = validate_plan_payload(payload)
    origin = resolve_place(data["origin"])
    destination = resolve_place(data["destination"])
    if _same_place(origin, destination):
        _raise_same_city()
    try:
        origin_tz = timezone_name(origin.lat, origin.lon)
        destination_tz = timezone_name(destination.lat, destination.lon)
    except Exception as exc:
        raise PlanError("Weather service failed", 502) from exc
    departure = _parse_departure(data["departure_at"], origin_tz)
    now = current_time()
    if departure <= now:
        raise PlanError(
            "Departure must be in the future.",
            400,
            {"departure_at": "must be in the future"},
        )
    if departure > departure_limit(now):
        raise PlanError(DEPARTURE_LIMIT_MESSAGE, 400, {"departure_at": "too far ahead"})

    try:
        raw_routes = fetch_routes((origin.lon, origin.lat), (destination.lon, destination.lat))
    except DirectionsError as exc:
        raise PlanError(str(exc), 422) from exc
    except Exception as exc:
        raise PlanError("Routing service failed", 502) from exc

    warnings: list[str] = []
    if data["sample_interval_miles"] == 50:
        warnings.append(
            "50-mile sampling can miss short weather events. Use 10 or 25 miles for a closer check."
        )
    if len(raw_routes) < 3:
        warnings.append("Fewer than three distinct routes were available for this trip.")

    sampled: list[tuple[RawRoute, list]] = []
    all_coords: list[Coord] = []
    for route in raw_routes:
        samples = sample_checkpoints(route.coordinates, data["sample_interval_miles"])
        if len(samples) < 2:
            _raise_same_city()
        sampled.append((route, samples))
        all_coords.extend((sample.lon, sample.lat) for sample in samples)

    latest_eta = max(
        departure + timedelta(seconds=route.duration_seconds) for route, _samples in sampled
    )
    if latest_eta > arrival_limit(now):
        raise PlanError(FORECAST_LIMIT_MESSAGE, 400, {"departure_at": "trip ends too late"})

    try:
        weather_series = fetch_hourly(
            all_coords,
            forecast_days=forecast_days_for(latest_eta, now),
        )
    except Exception as exc:
        raise PlanError("Weather service failed", 502) from exc

    series_index = 0
    built_routes = []
    summaries = []
    for index, (route, samples) in enumerate(sampled):
        elapsed = elapsed_seconds_at_miles(
            miles=[sample.mile for sample in samples],
            total_miles=samples[-1].mile,
            total_duration_seconds=route.duration_seconds,
            steps=route.steps or None,
        )
        checkpoints = []
        checkpoint_risks = []
        for sample, elapsed_seconds in zip(samples, elapsed):
            arrival = departure + timedelta(seconds=elapsed_seconds)
            try:
                weather = weather_at(weather_series[series_index], arrival)
            except ValueError as exc:
                raise PlanError("Weather service failed", 502) from exc
            series_index += 1
            risk = checkpoint_risk(
                weather.wind_mph,
                weather.rain_in_hr,
                weather.snow_in_hr,
                data["load_weight_lb"],
            )
            checkpoint_risks.append(CheckpointRisk(mile=sample.mile, risk=risk))
            checkpoints.append(
                {
                    "mile": round(sample.mile, 2),
                    "lat": sample.lat,
                    "lon": sample.lon,
                    "arrival_at": arrival.isoformat(),
                    "wind_mph": round(weather.wind_mph, 2),
                    "rain_in_hr": round(weather.rain_in_hr, 3),
                    "snow_in_hr": round(weather.snow_in_hr, 3),
                    "risk": risk,
                    "risk_drivers": _risk_drivers(
                        weather.wind_mph,
                        weather.rain_in_hr,
                        weather.snow_in_hr,
                        data["load_weight_lb"],
                    ),
                }
            )

        route_id = f"route-{index + 1}"
        summary = summarize_route(route_id, checkpoint_risks, int(route.duration_seconds))
        summaries.append(summary)
        eta = departure + timedelta(seconds=route.duration_seconds)
        built_routes.append(
            {
                "id": route_id,
                "label": ROUTE_LABELS[index],
                "geometry": route.geometry,
                "distance_miles": round(route.distance_miles, 1),
                "duration_seconds": int(route.duration_seconds),
                "eta": eta.isoformat(),
                "no_travel_miles": round(summary.no_travel_miles, 1),
                "severe_miles": round(summary.severe_miles, 1),
                "high_miles": round(summary.high_miles, 1),
                "moderate_miles": round(summary.moderate_miles, 1),
                "low_miles": round(summary.low_miles, 1),
                "average_risk": round(summary.average_risk, 2),
                "checkpoints": checkpoints,
            }
        )

    ranked_ids = [summary.route_id for summary in rank_routes(summaries)]
    built_routes.sort(key=lambda route: ranked_ids.index(route["id"]))
    if built_routes and all(route["no_travel_miles"] > 0 for route in built_routes):
        warnings.append("Every route includes No Travel miles. The recommended route is the least-bad option.")

    return {
        "origin": _place_payload(origin, origin_tz),
        "destination": _place_payload(destination, destination_tz),
        "departure_at": departure.isoformat(),
        "load_weight_lb": data["load_weight_lb"],
        "sample_interval_miles": data["sample_interval_miles"],
        "recommended_route_id": built_routes[0]["id"],
        "warnings": warnings,
        "routes": built_routes,
    }


def _parse_instant(value: str) -> datetime:
    try:
        parsed = datetime.fromisoformat(value)
    except (TypeError, ValueError) as exc:
        raise PlanError("Invalid time", 400, {"time": "must be ISO-8601"}) from exc
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def validate_heatmap_payload(payload: dict) -> dict:
    fields: dict[str, str] = {}
    try:
        load = float(payload.get("load_weight_lb"))
        if load <= 0:
            fields["load_weight_lb"] = "must be greater than 0"
    except (TypeError, ValueError):
        fields["load_weight_lb"] = "must be a number greater than 0"
        load = 0
    if not payload.get("departure_at"):
        fields["departure_at"] = "required"
    routes = payload.get("routes")
    if not isinstance(routes, list) or not routes:
        fields["routes"] = "required"
    elif any(not route.get("eta") for route in routes if isinstance(route, dict)):
        fields["routes"] = "each route needs an eta"
    if fields:
        raise PlanError("Validation failed", 400, fields)
    return {
        "load_weight_lb": load,
        "departure_at": payload["departure_at"],
        "routes": routes,
    }


def trip_hour_window(
    departure: datetime,
    arrival: datetime,
    now: datetime,
) -> tuple[datetime, datetime]:
    start = departure - timedelta(hours=1)
    if departure - now < timedelta(hours=1):
        start = now
    end = min(arrival + timedelta(hours=1), arrival_limit(now))
    return start, end


def build_heatmap(payload: dict) -> dict:
    data = validate_heatmap_payload(payload)
    geometries: list[list[Coord]] = []
    arrivals: list[datetime] = []
    for route in data["routes"]:
        coordinates = route.get("geometry", {}).get("coordinates") or []
        geometries.append([(float(lon), float(lat)) for lon, lat in coordinates])
        arrivals.append(_parse_instant(route["eta"]))

    now = current_time()
    departure = _parse_instant(data["departure_at"])
    latest_eta = max(arrivals)
    if latest_eta > arrival_limit(now):
        raise PlanError(FORECAST_LIMIT_MESSAGE, 400, {"departure_at": "trip ends too late"})

    start, end = trip_hour_window(departure, latest_eta, now)
    points = corridor_grid(geometries)
    try:
        series_list = fetch_hourly(points, forecast_days=forecast_days_for(end, now))
    except Exception as exc:
        raise PlanError("Weather service failed", 502) from exc

    hours = hours_between(start, end)
    heatmap_points = []
    for point, series in zip(points, series_list):
        risks = []
        winds = []
        rains = []
        snows = []
        for hour in hours:
            try:
                weather = weather_at(series, hour)
            except ValueError as exc:
                raise PlanError("Weather service failed", 502) from exc
            risks.append(
                checkpoint_risk(
                    weather.wind_mph,
                    weather.rain_in_hr,
                    weather.snow_in_hr,
                    data["load_weight_lb"],
                )
            )
            winds.append(round(weather.wind_mph, 2))
            rains.append(round(weather.rain_in_hr, 3))
            snows.append(round(weather.snow_in_hr, 3))
        heatmap_points.append(
            {
                "lat": point[1],
                "lon": point[0],
                "risk_by_hour": risks,
                "wind_mph_by_hour": winds,
                "rain_in_hr_by_hour": rains,
                "snow_in_hr_by_hour": snows,
            }
        )

    return {
        "generated_at": now.replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "departure_at": departure.isoformat(),
        "arrival_at": latest_eta.isoformat(),
        "hour_labels": [
            hour.replace(microsecond=0).isoformat().replace("+00:00", "Z") for hour in hours
        ],
        "points": heatmap_points,
    }
