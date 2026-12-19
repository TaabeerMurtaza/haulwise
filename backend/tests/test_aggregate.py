from apps.risk.aggregate import (
    CheckpointRisk,
    rank_routes,
    segment_risk,
    summarize_route,
)


def test_segment_risk_uses_worse_endpoint():
    assert segment_risk("low", "severe") == "severe"
    assert segment_risk("high", "moderate") == "high"
    assert segment_risk("no_travel", "severe") == "no_travel"


def test_summarize_route_assigns_segment_miles_to_worse_checkpoint():
    checkpoints = [
        CheckpointRisk(mile=0, risk="low"),
        CheckpointRisk(mile=25, risk="high"),
        CheckpointRisk(mile=50, risk="severe"),
        CheckpointRisk(mile=60, risk="low"),
    ]

    summary = summarize_route(
        route_id="route-1",
        checkpoints=checkpoints,
        duration_seconds=3600,
    )

    assert summary.high_miles == 25
    assert summary.severe_miles == 35
    assert summary.low_miles == 0
    assert summary.no_travel_miles == 0
    assert summary.moderate_miles == 0
    assert summary.average_risk == ((25 * 3) + (35 * 4)) / 60


def test_rank_prefers_fewer_severe_miles_over_shorter_travel_time():
    safer = summarize_route(
        route_id="safer",
        checkpoints=[
            CheckpointRisk(mile=0, risk="low"),
            CheckpointRisk(mile=100, risk="low"),
        ],
        duration_seconds=20000,
    )
    faster = summarize_route(
        route_id="faster",
        checkpoints=[
            CheckpointRisk(mile=0, risk="severe"),
            CheckpointRisk(mile=30, risk="severe"),
            CheckpointRisk(mile=100, risk="low"),
        ],
        duration_seconds=10000,
    )

    ranked = rank_routes([faster, safer])

    assert [route.route_id for route in ranked] == ["safer", "faster"]


def test_rank_prefers_fewer_no_travel_miles_before_severe_miles():
    clear = summarize_route(
        route_id="clear",
        checkpoints=[
            CheckpointRisk(mile=0, risk="severe"),
            CheckpointRisk(mile=50, risk="severe"),
        ],
        duration_seconds=10000,
    )
    blocked = summarize_route(
        route_id="blocked",
        checkpoints=[
            CheckpointRisk(mile=0, risk="no_travel"),
            CheckpointRisk(mile=5, risk="no_travel"),
            CheckpointRisk(mile=50, risk="low"),
        ],
        duration_seconds=9000,
    )

    ranked = rank_routes([blocked, clear])

    assert [route.route_id for route in ranked] == ["clear", "blocked"]


def test_rank_uses_high_miles_then_average_risk_then_duration():
    fewer_high = summarize_route(
        route_id="fewer-high",
        checkpoints=[
            CheckpointRisk(mile=0, risk="low"),
            CheckpointRisk(mile=10, risk="high"),
            CheckpointRisk(mile=20, risk="low"),
            CheckpointRisk(mile=100, risk="low"),
        ],
        duration_seconds=12000,
    )
    more_high = summarize_route(
        route_id="more-high",
        checkpoints=[
            CheckpointRisk(mile=0, risk="low"),
            CheckpointRisk(mile=40, risk="high"),
            CheckpointRisk(mile=50, risk="low"),
            CheckpointRisk(mile=100, risk="low"),
        ],
        duration_seconds=8000,
    )

    ranked = rank_routes([more_high, fewer_high])

    assert ranked[0].route_id == "fewer-high"


def test_rank_breaks_remaining_ties_by_shortest_duration():
    slower = summarize_route(
        route_id="slower",
        checkpoints=[
            CheckpointRisk(mile=0, risk="low"),
            CheckpointRisk(mile=80, risk="low"),
        ],
        duration_seconds=9000,
    )
    quicker = summarize_route(
        route_id="quicker",
        checkpoints=[
            CheckpointRisk(mile=0, risk="low"),
            CheckpointRisk(mile=80, risk="low"),
        ],
        duration_seconds=7000,
    )

    ranked = rank_routes([slower, quicker])

    assert [route.route_id for route in ranked] == ["quicker", "slower"]
