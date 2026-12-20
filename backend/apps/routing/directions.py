"""Fetch up to three distinct driving routes from Mapbox.

If alternatives are not distinct enough, the client retries with motorways
excluded and then with perpendicular via-points.
"""

import math
from dataclasses import dataclass

import requests
from django.conf import settings

from apps.routing.geometry import (
    Coord,
    destination_point,
    haversine_miles,
    point_at_mile,
    route_length_miles,
)

MAPBOX_DIRECTIONS_URL = (
    "https://api.mapbox.com/directions/v5/mapbox/driving/{coordinates}"
)
METERS_PER_MILE = 1609.344


class DirectionsError(Exception):
    pass


@dataclass(frozen=True)
class RawRoute:
    geometry: dict
    coordinates: list[Coord]
    distance_miles: float
    duration_seconds: float
    steps: list[tuple[float, float]]


def _token() -> str:
    token = settings.MAPBOX_ACCESS_TOKEN
    if not token:
        raise DirectionsError("Mapbox access token is not configured")
    return token


def _parse_route(payload: dict) -> RawRoute:
    coordinates = [
        (float(lon), float(lat)) for lon, lat in payload["geometry"]["coordinates"]
    ]
    steps: list[tuple[float, float]] = []
    for leg in payload.get("legs") or []:
        for step in leg.get("steps") or []:
            steps.append(
                (
                    float(step.get("distance", 0)) / METERS_PER_MILE,
                    float(step.get("duration", 0)),
                )
            )
    return RawRoute(
        geometry=payload["geometry"],
        coordinates=coordinates,
        distance_miles=float(payload["distance"]) / METERS_PER_MILE,
        duration_seconds=float(payload["duration"]),
        steps=steps,
    )


def _request_routes(
    coordinates: list[Coord],
    exclude_motorway: bool = False,
) -> list[RawRoute]:
    path = ";".join(f"{lon},{lat}" for lon, lat in coordinates)
    params = {
        "access_token": _token(),
        "alternatives": "true",
        "geometries": "geojson",
        "overview": "full",
        "steps": "true",
    }
    if exclude_motorway:
        params["exclude"] = "motorway"

    response = requests.get(
        MAPBOX_DIRECTIONS_URL.format(coordinates=path),
        params=params,
        timeout=30,
    )
    response.raise_for_status()
    payload = response.json()
    if payload.get("code") != "Ok":
        return []
    return [_parse_route(route) for route in payload.get("routes") or []]


def _sampled_points(coords: list[Coord], samples: int = 20) -> list[Coord]:
    length = route_length_miles(coords)
    if length == 0:
        return [coords[0]]
    return [
        point_at_mile(coords, length * index / (samples - 1)) for index in range(samples)
    ]


def _overlap_ratio(left: list[Coord], right: list[Coord]) -> float:
    left_points = _sampled_points(left)
    right_points = _sampled_points(right)
    hits = 0
    for point in left_points:
        if min(haversine_miles(point, other) for other in right_points) <= 1:
            hits += 1
    return hits / len(left_points)


def routes_are_duplicates(left: dict, right: dict) -> bool:
    longer = max(left["distance_miles"], right["distance_miles"])
    shorter = min(left["distance_miles"], right["distance_miles"])
    if longer == 0:
        return True
    if (longer - shorter) / longer >= 0.02:
        return False
    return _overlap_ratio(left["coordinates"], right["coordinates"]) > 0.9


def _as_compare(route: RawRoute) -> dict:
    return {
        "distance_miles": route.distance_miles,
        "coordinates": route.coordinates,
    }


def _unique_routes(routes: list[RawRoute]) -> list[RawRoute]:
    unique: list[RawRoute] = []
    for route in routes:
        if all(
            not routes_are_duplicates(_as_compare(route), _as_compare(existing))
            for existing in unique
        ):
            unique.append(route)
    return unique


def _via_points(origin: Coord, destination: Coord) -> list[Coord]:
    mid = ((origin[0] + destination[0]) / 2, (origin[1] + destination[1]) / 2)
    trip_miles = haversine_miles(origin, destination)
    offset = min(80.0, max(10.0, trip_miles * 0.2))
    d_lon = destination[0] - origin[0]
    d_lat = destination[1] - origin[1]
    heading = 90.0 if d_lon == 0 and d_lat == 0 else math.degrees(math.atan2(d_lon, d_lat))
    return [
        destination_point(mid, heading + 90, offset),
        destination_point(mid, heading - 90, offset),
    ]


def fetch_routes(origin: Coord, destination: Coord) -> list[RawRoute]:
    candidates = _request_routes([origin, destination])
    unique = _unique_routes(candidates)

    if len(unique) < 3:
        unique = _unique_routes(
            unique + _request_routes([origin, destination], exclude_motorway=True)
        )

    if len(unique) < 3:
        for via in _via_points(origin, destination):
            unique = _unique_routes(unique + _request_routes([origin, via, destination]))
            if len(unique) >= 3:
                break

    if not unique:
        raise DirectionsError("No route found")

    unique.sort(key=lambda route: route.duration_seconds)
    return unique[:3]
