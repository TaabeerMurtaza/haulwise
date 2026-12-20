from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pytest
import requests
from rest_framework.test import APIClient

from apps.routing.directions import RawRoute
from apps.routing.geocode import Place
from apps.weather.interpolate import HourlySeries


PLAN_PAYLOAD = {
    "origin": "Chicago, IL",
    "destination": "Dallas, TX",
    "departure_at": "2026-12-20T08:00:00",
    "load_weight_lb": 36000,
    "sample_interval_miles": 25,
}


def _series(hours: int = 96) -> HourlySeries:
    start = datetime(2026, 12, 19, 0, tzinfo=timezone.utc)
    times = [start + timedelta(hours=offset) for offset in range(hours)]
    return HourlySeries(
        times=times,
        wind_mph=[12.0] * hours,
        rain_in_hr=[0.0] * hours,
        snow_in_hr=[0.0] * hours,
    )


def _raw_route(route_id_offset: float, duration: float) -> RawRoute:
    coordinates = [
        (-87.6298, 41.8781),
        (-90.0 + route_id_offset, 38.0),
        (-96.7970, 32.7767),
    ]
    return RawRoute(
        geometry={"type": "LineString", "coordinates": [list(point) for point in coordinates]},
        coordinates=coordinates,
        distance_miles=900 + route_id_offset,
        duration_seconds=duration,
        steps=[],
    )


@pytest.fixture
def client():
    return APIClient()


@pytest.mark.django_db
def test_plan_rejects_invalid_interval(client):
    payload = {**PLAN_PAYLOAD, "sample_interval_miles": 15}
    response = client.post("/api/plan", payload, format="json")

    assert response.status_code == 400
    assert "sample_interval_miles" in response.json()["fields"]


@pytest.mark.django_db
def test_plan_rejects_non_positive_load(client):
    payload = {**PLAN_PAYLOAD, "load_weight_lb": 0}
    response = client.post("/api/plan", payload, format="json")

    assert response.status_code == 400
    assert "load_weight_lb" in response.json()["fields"]


@pytest.mark.django_db
def test_plan_returns_ranked_routes_with_checkpoints(client):
    places = {
        "Chicago, IL": Place("Chicago, Illinois, United States", -87.6298, 41.8781),
        "Dallas, TX": Place("Dallas, Texas, United States", -96.7970, 32.7767),
    }

    def fake_geocode(query: str) -> Place:
        return places[query]

    routes = [
        _raw_route(0, 54000),
        _raw_route(1, 55000),
        _raw_route(2, 56000),
    ]

    with (
        patch(
            "apps.routing.planner.current_time",
            return_value=datetime(2026, 12, 19, 15, tzinfo=timezone.utc),
        ),
        patch("apps.routing.planner.geocode", side_effect=fake_geocode),
        patch("apps.routing.planner.timezone_name", return_value="America/Chicago"),
        patch("apps.routing.planner.fetch_routes", return_value=routes),
        patch(
            "apps.routing.planner.fetch_hourly",
            side_effect=lambda coords, forecast_days=3: [_series() for _ in coords],
        ),
    ):
        response = client.post("/api/plan", PLAN_PAYLOAD, format="json")

    assert response.status_code == 200
    body = response.json()
    assert body["recommended_route_id"] == body["routes"][0]["id"]
    assert len(body["routes"]) == 3
    assert body["origin"]["timezone"] == "America/Chicago"
    assert body["routes"][0]["checkpoints"]
    assert body["routes"][0]["checkpoints"][0]["risk"] == "low"
    assert "average_risk" in body["routes"][0]


FIFTY_MILE_WARNING = (
    "50-mile sampling can miss short weather events. Use 10 or 25 miles for a closer check."
)


def _plan_with_interval(client, interval, routes=None):
    places = {
        "Chicago, IL": Place("Chicago, Illinois, United States", -87.6298, 41.8781),
        "Dallas, TX": Place("Dallas, Texas, United States", -96.7970, 32.7767),
    }
    if routes is None:
        routes = [
            _raw_route(0, 54000),
            _raw_route(1, 55000),
            _raw_route(2, 56000),
        ]
    payload = {**PLAN_PAYLOAD, "sample_interval_miles": interval}

    with (
        patch(
            "apps.routing.planner.current_time",
            return_value=datetime(2026, 12, 19, 15, tzinfo=timezone.utc),
        ),
        patch("apps.routing.planner.geocode", side_effect=lambda query: places[query]),
        patch("apps.routing.planner.timezone_name", return_value="America/Chicago"),
        patch("apps.routing.planner.fetch_routes", return_value=routes),
        patch(
            "apps.routing.planner.fetch_hourly",
            side_effect=lambda coords, forecast_days=3: [_series() for _ in coords],
        ),
    ):
        return client.post("/api/plan", payload, format="json")


@pytest.mark.django_db
def test_plan_warns_when_sampling_every_fifty_miles(client):
    response = _plan_with_interval(client, 50)

    assert response.status_code == 200
    assert FIFTY_MILE_WARNING in response.json()["warnings"]


@pytest.mark.django_db
def test_plan_does_not_warn_about_fifty_mile_sampling_at_ten_or_twenty_five(client):
    for interval in (10, 25):
        response = _plan_with_interval(client, interval)

        assert response.status_code == 200
        assert FIFTY_MILE_WARNING not in response.json()["warnings"]


@pytest.mark.django_db
def test_plan_keeps_other_warnings_when_sampling_every_fifty_miles(client):
    routes = [
        _raw_route(0, 54000),
        _raw_route(1, 55000),
    ]
    response = _plan_with_interval(client, 50, routes=routes)

    assert response.status_code == 200
    warnings = response.json()["warnings"]
    assert "Fewer than three distinct routes were available for this trip." in warnings
    assert FIFTY_MILE_WARNING in warnings


@pytest.mark.django_db
def test_plan_rejects_same_origin_and_destination(client):
    chicago = Place("Chicago, Illinois, United States", -87.6298, 41.8781)
    payload = {**PLAN_PAYLOAD, "destination": "Chicago, IL"}
    same_city_route = RawRoute(
        geometry={
            "type": "LineString",
            "coordinates": [[-87.6298, 41.8781], [-87.6298, 41.8781]],
        },
        coordinates=[(-87.6298, 41.8781), (-87.6298, 41.8781)],
        distance_miles=0,
        duration_seconds=0,
        steps=[],
    )

    with (
        patch(
            "apps.routing.planner.current_time",
            return_value=datetime(2026, 12, 19, 15, tzinfo=timezone.utc),
        ),
        patch("apps.routing.planner.geocode", return_value=chicago),
        patch("apps.routing.planner.timezone_name", return_value="America/Chicago"),
        patch("apps.routing.planner.fetch_routes", return_value=[same_city_route]),
        patch(
            "apps.routing.planner.fetch_hourly",
            side_effect=lambda coords, forecast_days=3: [_series() for _ in coords],
        ),
    ):
        response = client.post("/api/plan", payload, format="json")

    assert response.status_code == 400
    assert "application/json" in response["Content-Type"]
    body = response.json()
    assert body["error"] == "Origin and destination must be different places."
    assert "destination" in body["fields"]


@pytest.mark.django_db
def test_plan_returns_502_json_when_geocode_http_fails(client):
    with (
        patch(
            "apps.routing.planner.current_time",
            return_value=datetime(2026, 12, 19, 15, tzinfo=timezone.utc),
        ),
        patch(
            "apps.routing.planner.geocode",
            side_effect=requests.HTTPError("mapbox geocode failed"),
        ),
    ):
        response = client.post("/api/plan", PLAN_PAYLOAD, format="json")

    assert response.status_code == 502
    assert "application/json" in response["Content-Type"]
    assert "error" in response.json()


@pytest.mark.django_db
def test_plan_returns_502_when_timezone_lookup_fails(client):
    places = {
        "Chicago, IL": Place("Chicago, Illinois, United States", -87.6298, 41.8781),
        "Dallas, TX": Place("Dallas, Texas, United States", -96.7970, 32.7767),
    }

    with (
        patch(
            "apps.routing.planner.current_time",
            return_value=datetime(2026, 12, 19, 15, tzinfo=timezone.utc),
        ),
        patch("apps.routing.planner.geocode", side_effect=lambda query: places[query]),
        patch(
            "apps.routing.planner.timezone_name",
            side_effect=requests.HTTPError("timezone lookup failed"),
        ),
    ):
        response = client.post("/api/plan", PLAN_PAYLOAD, format="json")

    assert response.status_code == 502
    assert "application/json" in response["Content-Type"]
    assert response.json()["error"] == "Weather service failed"


@pytest.mark.django_db
def test_plan_returns_502_when_hourly_series_is_too_short(client):
    places = {
        "Chicago, IL": Place("Chicago, Illinois, United States", -87.6298, 41.8781),
        "Dallas, TX": Place("Dallas, Texas, United States", -96.7970, 32.7767),
    }
    routes = [
        _raw_route(0, 54000),
        _raw_route(1, 55000),
        _raw_route(2, 56000),
    ]

    with (
        patch(
            "apps.routing.planner.current_time",
            return_value=datetime(2026, 12, 19, 15, tzinfo=timezone.utc),
        ),
        patch("apps.routing.planner.geocode", side_effect=lambda query: places[query]),
        patch("apps.routing.planner.timezone_name", return_value="America/Chicago"),
        patch("apps.routing.planner.fetch_routes", return_value=routes),
        patch(
            "apps.routing.planner.fetch_hourly",
            side_effect=lambda coords, forecast_days=3: [_series(hours=2) for _ in coords],
        ),
    ):
        response = client.post("/api/plan", PLAN_PAYLOAD, format="json")

    assert response.status_code == 502
    assert "application/json" in response["Content-Type"]
    assert response.json()["error"] == "Weather service failed"


@pytest.mark.django_db
def test_plan_returns_502_when_weather_fetch_fails(client):
    places = {
        "Chicago, IL": Place("Chicago, Illinois, United States", -87.6298, 41.8781),
        "Dallas, TX": Place("Dallas, Texas, United States", -96.7970, 32.7767),
    }
    routes = [
        _raw_route(0, 54000),
        _raw_route(1, 55000),
        _raw_route(2, 56000),
    ]

    with (
        patch(
            "apps.routing.planner.current_time",
            return_value=datetime(2026, 12, 19, 15, tzinfo=timezone.utc),
        ),
        patch("apps.routing.planner.geocode", side_effect=lambda query: places[query]),
        patch("apps.routing.planner.timezone_name", return_value="America/Chicago"),
        patch("apps.routing.planner.fetch_routes", return_value=routes),
        patch(
            "apps.routing.planner.fetch_hourly",
            side_effect=RuntimeError("weather fetch failed"),
        ),
    ):
        response = client.post("/api/plan", PLAN_PAYLOAD, format="json")

    assert response.status_code == 502
    assert "application/json" in response["Content-Type"]
    assert response.json()["error"] == "Weather service failed"


@pytest.mark.django_db
def test_plan_rejects_past_departure(client):
    now = datetime(2026, 12, 19, 15, tzinfo=timezone.utc)
    payload = {**PLAN_PAYLOAD, "departure_at": "2026-12-19T08:00:00"}
    places = {
        "Chicago, IL": Place("Chicago, Illinois, United States", -87.6298, 41.8781),
        "Dallas, TX": Place("Dallas, Texas, United States", -96.7970, 32.7767),
    }

    with (
        patch("apps.routing.planner.current_time", return_value=now),
        patch("apps.routing.planner.geocode", side_effect=lambda query: places[query]),
        patch("apps.routing.planner.timezone_name", return_value="America/Chicago"),
    ):
        response = client.post("/api/plan", payload, format="json")

    assert response.status_code == 400
    assert "application/json" in response["Content-Type"]
    body = response.json()
    assert body["error"] == "Departure must be in the future."
    assert "departure_at" in body["fields"]


@pytest.mark.django_db
def test_plan_rejects_departure_after_fourteen_days(client):
    now = datetime(2026, 12, 19, 15, tzinfo=timezone.utc)
    payload = {**PLAN_PAYLOAD, "departure_at": "2027-01-03T08:00:00"}

    places = {
        "Chicago, IL": Place("Chicago, Illinois, United States", -87.6298, 41.8781),
        "Dallas, TX": Place("Dallas, Texas, United States", -96.7970, 32.7767),
    }

    with (
        patch("apps.routing.planner.current_time", return_value=now),
        patch("apps.routing.planner.geocode", side_effect=lambda query: places[query]),
        patch("apps.routing.planner.timezone_name", return_value="America/Chicago"),
    ):
        response = client.post("/api/plan", payload, format="json")

    assert response.status_code == 400
    assert "14 days" in response.json()["error"]


@pytest.mark.django_db
def test_plan_rejects_arrival_after_fifteen_days(client):
    now = datetime(2026, 12, 19, 15, tzinfo=timezone.utc)
    payload = {**PLAN_PAYLOAD, "departure_at": "2027-01-02T08:00:00"}
    routes = [
        _raw_route(0, 40 * 3600),
        _raw_route(1, 41 * 3600),
        _raw_route(2, 42 * 3600),
    ]

    with (
        patch("apps.routing.planner.current_time", return_value=now),
        patch(
            "apps.routing.planner.geocode",
            side_effect=[
                Place("Chicago, Illinois, United States", -87.6298, 41.8781),
                Place("Dallas, Texas, United States", -96.7970, 32.7767),
            ],
        ),
        patch("apps.routing.planner.timezone_name", return_value="America/Chicago"),
        patch("apps.routing.planner.fetch_routes", return_value=routes),
    ):
        response = client.post("/api/plan", payload, format="json")

    assert response.status_code == 400
    assert "15 days" in response.json()["error"]


@pytest.mark.django_db
def test_plan_requests_forecast_days_through_arrival(client):
    now = datetime(2026, 12, 19, 15, tzinfo=timezone.utc)
    places = {
        "Chicago, IL": Place("Chicago, Illinois, United States", -87.6298, 41.8781),
        "Dallas, TX": Place("Dallas, Texas, United States", -96.7970, 32.7767),
    }
    routes = [
        _raw_route(0, 54000),
        _raw_route(1, 55000),
        _raw_route(2, 56000),
    ]
    captured: dict[str, int] = {}

    def fake_weather(coords, forecast_days=3):
        captured["forecast_days"] = forecast_days
        return [_series() for _ in coords]

    with (
        patch("apps.routing.planner.current_time", return_value=now),
        patch("apps.routing.planner.geocode", side_effect=lambda query: places[query]),
        patch("apps.routing.planner.timezone_name", return_value="America/Chicago"),
        patch("apps.routing.planner.fetch_routes", return_value=routes),
        patch("apps.routing.planner.fetch_hourly", side_effect=fake_weather),
    ):
        response = client.post("/api/plan", PLAN_PAYLOAD, format="json")

    assert response.status_code == 200
    assert captured["forecast_days"] == 3


@pytest.mark.django_db
def test_plan_requests_next_forecast_day_when_arrival_is_2330(client):
    now = datetime(2026, 12, 19, 15, tzinfo=timezone.utc)
    places = {
        "Chicago, IL": Place("Chicago, Illinois, United States", -87.6298, 41.8781),
        "Dallas, TX": Place("Dallas, Texas, United States", -96.7970, 32.7767),
    }
    # 08:00 America/Chicago on Dec 20 is 14:00 UTC; 33.5h later is Dec 21 23:30 UTC.
    routes = [
        _raw_route(0, 33.5 * 3600),
        _raw_route(1, 33.5 * 3600),
        _raw_route(2, 33.5 * 3600),
    ]
    captured: dict[str, int] = {}

    def fake_weather(coords, forecast_days=3):
        captured["forecast_days"] = forecast_days
        return [_series(hours=120) for _ in coords]

    with (
        patch("apps.routing.planner.current_time", return_value=now),
        patch("apps.routing.planner.geocode", side_effect=lambda query: places[query]),
        patch("apps.routing.planner.timezone_name", return_value="America/Chicago"),
        patch("apps.routing.planner.fetch_routes", return_value=routes),
        patch("apps.routing.planner.fetch_hourly", side_effect=fake_weather),
    ):
        response = client.post("/api/plan", PLAN_PAYLOAD, format="json")

    assert response.status_code == 200
    assert captured["forecast_days"] == 4


@pytest.mark.django_db
def test_heatmap_requests_sixteen_forecast_days_on_last_arrival_date(client):
    now = datetime(2026, 12, 19, 15, tzinfo=timezone.utc)
    payload = {
        "load_weight_lb": 36000,
        "departure_at": "2027-01-03T12:00:00Z",
        "routes": [
            {
                "id": "route-1",
                "eta": "2027-01-03T14:00:00Z",
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[-87.6298, 41.8781], [-96.7970, 32.7767]],
                },
            }
        ],
    }
    captured: dict[str, int] = {}

    def fake_weather(coords, forecast_days=3):
        captured["forecast_days"] = forecast_days
        start = datetime(2026, 12, 19, 0, tzinfo=timezone.utc)
        hours = 16 * 24
        times = [start + timedelta(hours=offset) for offset in range(hours)]
        series = HourlySeries(
            times=times,
            wind_mph=[12.0] * hours,
            rain_in_hr=[0.0] * hours,
            snow_in_hr=[0.0] * hours,
        )
        return [series for _ in coords]

    with (
        patch("apps.routing.planner.current_time", return_value=now),
        patch("apps.routing.planner.fetch_hourly", side_effect=fake_weather),
    ):
        response = client.post("/api/heatmap", payload, format="json")

    assert response.status_code == 200
    assert captured["forecast_days"] == 16
    assert response.json()["hour_labels"][-1] == "2027-01-03T15:00:00Z"


@pytest.mark.django_db
def test_heatmap_returns_trip_window_hours_and_weather(client):
    now = datetime(2026, 12, 19, 15, tzinfo=timezone.utc)
    payload = {
        "load_weight_lb": 36000,
        "departure_at": "2026-12-20T08:00:00-06:00",
        "routes": [
            {
                "id": "route-1",
                "eta": "2026-12-20T23:00:00-06:00",
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[-87.6298, 41.8781], [-96.7970, 32.7767]],
                },
            }
        ],
    }

    with (
        patch("apps.routing.planner.current_time", return_value=now),
        patch(
            "apps.routing.planner.fetch_hourly",
            side_effect=lambda coords, forecast_days=3: [
                _series() for _ in coords
            ],
        ),
    ):
        response = client.post("/api/heatmap", payload, format="json")

    assert response.status_code == 200
    body = response.json()
    assert body["hour_labels"][0] == "2026-12-20T13:00:00Z"
    assert body["hour_labels"][-1] == "2026-12-21T06:00:00Z"
    assert len(body["hour_labels"]) == 18
    arrival = datetime.fromisoformat(body["arrival_at"])
    last_hour = datetime.fromisoformat(body["hour_labels"][-1].replace("Z", "+00:00"))
    margin = last_hour - arrival
    assert timedelta(hours=1) <= margin < timedelta(hours=2)
    assert body["points"]
    point = body["points"][0]
    assert len(point["risk_by_hour"]) == 18
    assert len(point["wind_mph_by_hour"]) == 18
    assert len(point["rain_in_hr_by_hour"]) == 18
    assert len(point["snow_in_hr_by_hour"]) == 18


@pytest.mark.django_db
def test_heatmap_starts_at_the_current_hour_when_departure_is_soon(client):
    now = datetime(2026, 12, 19, 15, 10, tzinfo=timezone.utc)
    payload = {
        "load_weight_lb": 36000,
        "departure_at": "2026-12-19T15:40:00Z",
        "routes": [
            {
                "id": "route-1",
                "eta": "2026-12-19T20:00:00Z",
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[-87.6298, 41.8781], [-96.7970, 32.7767]],
                },
            }
        ],
    }

    with (
        patch("apps.routing.planner.current_time", return_value=now),
        patch(
            "apps.routing.planner.fetch_hourly",
            side_effect=lambda coords, forecast_days=3: [
                _series() for _ in coords
            ],
        ),
    ):
        response = client.post("/api/heatmap", payload, format="json")

    assert response.status_code == 200
    assert response.json()["hour_labels"][0] == "2026-12-19T15:00:00Z"


@pytest.mark.django_db
def test_heatmap_keeps_at_least_one_hour_after_a_late_arrival(client):
    now = datetime(2026, 12, 19, 15, tzinfo=timezone.utc)
    payload = {
        "load_weight_lb": 36000,
        "departure_at": "2026-12-20T08:00:00-06:00",
        "routes": [
            {
                "id": "route-1",
                "eta": "2026-12-20T23:57:00-06:00",
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[-87.6298, 41.8781], [-96.7970, 32.7767]],
                },
            }
        ],
    }

    with (
        patch("apps.routing.planner.current_time", return_value=now),
        patch(
            "apps.routing.planner.fetch_hourly",
            side_effect=lambda coords, forecast_days=3: [
                _series() for _ in coords
            ],
        ),
    ):
        response = client.post("/api/heatmap", payload, format="json")

    assert response.status_code == 200
    body = response.json()
    arrival = datetime.fromisoformat(body["arrival_at"])
    last_hour = datetime.fromisoformat(body["hour_labels"][-1].replace("Z", "+00:00"))
    margin = last_hour - arrival
    assert body["hour_labels"][-1] == "2026-12-21T07:00:00Z"
    assert timedelta(hours=1) <= margin < timedelta(hours=2)
