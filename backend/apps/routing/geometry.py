"""Route geometry helpers: sampling, ETA interpolation, and corridor grids.

Checkpoint miles use haversine distance along the Mapbox line. Arrival time
uses step durations when they are present, otherwise uniform speed.
"""

import math
from dataclasses import dataclass

EARTH_RADIUS_MILES = 3958.7613

Coord = tuple[float, float]


@dataclass(frozen=True)
class Sample:
    mile: float
    lon: float
    lat: float


def haversine_miles(start: Coord, end: Coord) -> float:
    lon1, lat1 = start
    lon2, lat2 = end
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    return 2 * EARTH_RADIUS_MILES * math.asin(math.sqrt(a))


def route_length_miles(coords: list[Coord]) -> float:
    if len(coords) < 2:
        return 0.0
    return sum(haversine_miles(start, end) for start, end in zip(coords, coords[1:]))


def _cumulative_miles(coords: list[Coord]) -> list[float]:
    miles = [0.0]
    for start, end in zip(coords, coords[1:]):
        miles.append(miles[-1] + haversine_miles(start, end))
    return miles


def _interpolate(start: Coord, end: Coord, fraction: float) -> Coord:
    lon = start[0] + (end[0] - start[0]) * fraction
    lat = start[1] + (end[1] - start[1]) * fraction
    return (lon, lat)


def point_at_mile(coords: list[Coord], mile: float) -> Coord:
    if not coords:
        raise ValueError("route geometry is empty")
    if len(coords) == 1 or mile <= 0:
        return coords[0]

    cumulative = _cumulative_miles(coords)
    total = cumulative[-1]
    if mile >= total:
        return coords[-1]

    for index in range(1, len(coords)):
        if cumulative[index] >= mile:
            segment = cumulative[index] - cumulative[index - 1]
            fraction = 0 if segment == 0 else (mile - cumulative[index - 1]) / segment
            return _interpolate(coords[index - 1], coords[index], fraction)
    return coords[-1]


def sample_checkpoints(coords: list[Coord], interval_miles: float) -> list[Sample]:
    if interval_miles <= 0:
        raise ValueError("sample interval must be positive")
    if len(coords) < 2:
        raise ValueError("route geometry needs at least two points")

    total = route_length_miles(coords)
    targets = [0.0]
    mile = interval_miles
    while mile < total:
        targets.append(mile)
        mile += interval_miles
    if targets[-1] != total:
        targets.append(total)

    samples: list[Sample] = []
    for target in targets:
        lon, lat = point_at_mile(coords, target)
        samples.append(Sample(mile=target, lon=lon, lat=lat))
    return samples


def elapsed_seconds_at_miles(
    miles: list[float],
    total_miles: float,
    total_duration_seconds: float,
    steps: list[tuple[float, float]] | None = None,
) -> list[float]:
    if total_miles <= 0:
        return [0.0 for _ in miles]

    if not steps:
        return [
            0.0 if total_miles == 0 else (mile / total_miles) * total_duration_seconds
            for mile in miles
        ]

    markers: list[tuple[float, float]] = [(0.0, 0.0)]
    distance_acc = 0.0
    duration_acc = 0.0
    for distance, duration in steps:
        distance_acc += distance
        duration_acc += duration
        markers.append((distance_acc, duration_acc))

    elapsed: list[float] = []
    for mile in miles:
        if mile <= 0:
            elapsed.append(0.0)
            continue
        if mile >= markers[-1][0]:
            elapsed.append(markers[-1][1])
            continue
        for index in range(1, len(markers)):
            start_mile, start_time = markers[index - 1]
            end_mile, end_time = markers[index]
            if end_mile >= mile:
                span = end_mile - start_mile
                fraction = 0 if span == 0 else (mile - start_mile) / span
                elapsed.append(start_time + (end_time - start_time) * fraction)
                break
    return elapsed


def _bearing_degrees(start: Coord, end: Coord) -> float:
    lon1, lat1 = map(math.radians, start)
    lon2, lat2 = map(math.radians, end)
    d_lon = lon2 - lon1
    x = math.sin(d_lon) * math.cos(lat2)
    y = math.cos(lat1) * math.sin(lat2) - math.sin(lat1) * math.cos(lat2) * math.cos(
        d_lon
    )
    return (math.degrees(math.atan2(x, y)) + 360) % 360


def destination_point(start: Coord, bearing_degrees: float, miles: float) -> Coord:
    lon1, lat1 = map(math.radians, start)
    bearing = math.radians(bearing_degrees)
    angular = miles / EARTH_RADIUS_MILES
    lat2 = math.asin(
        math.sin(lat1) * math.cos(angular)
        + math.cos(lat1) * math.sin(angular) * math.cos(bearing)
    )
    lon2 = lon1 + math.atan2(
        math.sin(bearing) * math.sin(angular) * math.cos(lat1),
        math.cos(angular) - math.sin(lat1) * math.sin(lat2),
    )
    return (math.degrees(lon2), math.degrees(lat2))


def _dedupe(points: list[Coord], min_miles: float) -> list[Coord]:
    kept: list[Coord] = []
    for point in points:
        if all(haversine_miles(point, existing) >= min_miles for existing in kept):
            kept.append(point)
    return kept


def corridor_grid(
    routes: list[list[Coord]],
    buffer_miles: float = 25,
    spacing_miles: float = 15,
    cap: int = 250,
) -> list[Coord]:
    spacing = spacing_miles
    points: list[Coord] = []

    while True:
        points = []
        for route in routes:
            if len(route) < 2:
                continue
            samples = sample_checkpoints(route, spacing)
            for index, sample in enumerate(samples):
                origin = (sample.lon, sample.lat)
                points.append(origin)
                nxt = samples[min(index + 1, len(samples) - 1)]
                prev = samples[max(index - 1, 0)]
                heading = _bearing_degrees((prev.lon, prev.lat), (nxt.lon, nxt.lat))
                for offset in (15, buffer_miles):
                    points.append(destination_point(origin, heading + 90, offset))
                    points.append(destination_point(origin, heading - 90, offset))
        points = _dedupe(points, min_miles=10)
        if len(points) <= cap or spacing >= 80:
            return points[:cap]
        spacing *= 1.5
