import math

from apps.routing.geometry import (
    Coord,
    corridor_grid,
    elapsed_seconds_at_miles,
    haversine_miles,
    route_length_miles,
    sample_checkpoints,
)


ORIGIN: Coord = (-87.6298, 41.8781)
NORTH_ONE_DEGREE: Coord = (-87.6298, 42.8781)


def test_haversine_same_point_is_zero():
    assert haversine_miles(ORIGIN, ORIGIN) == 0


def test_haversine_one_degree_latitude_is_about_69_miles():
    distance = haversine_miles(ORIGIN, NORTH_ONE_DEGREE)
    assert 68.5 < distance < 69.5


def test_sample_checkpoints_includes_origin_interval_and_destination():
    destination: Coord = (-87.6298, 42.8781)
    coords = [ORIGIN, destination]
    interval = 25

    samples = sample_checkpoints(coords, interval)
    total = route_length_miles(coords)

    assert samples[0].mile == 0
    assert samples[0].lat == ORIGIN[1]
    assert samples[-1].mile == total
    assert samples[-1].lat == destination[1]
    interior = [sample.mile for sample in samples[1:-1]]
    assert interior == [25, 50]


def test_short_route_with_large_interval_still_returns_endpoints():
    destination: Coord = (-87.6298, 41.9781)
    samples = sample_checkpoints([ORIGIN, destination], 50)

    assert len(samples) == 2
    assert samples[0].mile == 0
    assert samples[-1].mile == route_length_miles([ORIGIN, destination])


def test_elapsed_seconds_uses_uniform_speed_without_steps():
    elapsed = elapsed_seconds_at_miles(
        miles=[0, 25, 50],
        total_miles=50,
        total_duration_seconds=5000,
    )

    assert elapsed == [0, 2500, 5000]


def test_elapsed_seconds_follows_step_durations_when_present():
    elapsed = elapsed_seconds_at_miles(
        miles=[0, 10, 20],
        total_miles=20,
        total_duration_seconds=3000,
        steps=[(10, 600), (10, 2400)],
    )

    assert elapsed[0] == 0
    assert elapsed[1] == 600
    assert elapsed[2] == 3000


def test_corridor_grid_returns_points_and_respects_cap():
    route_a = [ORIGIN, NORTH_ONE_DEGREE]
    route_b = [(-87.7298, 41.8781), (-87.7298, 42.8781)]

    points = corridor_grid([route_a, route_b], cap=40)

    assert 1 < len(points) <= 40
    assert all(isinstance(point, tuple) and len(point) == 2 for point in points)


def test_route_length_sums_segment_distances():
    mid: Coord = (-87.6298, 42.3781)
    coords = [ORIGIN, mid, NORTH_ONE_DEGREE]
    expected = haversine_miles(ORIGIN, mid) + haversine_miles(mid, NORTH_ONE_DEGREE)

    assert math.isclose(route_length_miles(coords), expected)
