"""Summarize route risk miles and rank routes.

Each segment inherits the worse of its two checkpoint classes. Ranking prefers
fewest No Travel miles, then Severe, High, average risk, and travel time.
"""

from dataclasses import dataclass

from apps.risk.classify import RiskClass, worse_risk

RISK_SCORE: dict[RiskClass, int] = {
    "low": 1,
    "moderate": 2,
    "high": 3,
    "severe": 4,
    "no_travel": 5,
}


@dataclass(frozen=True)
class CheckpointRisk:
    mile: float
    risk: RiskClass


@dataclass(frozen=True)
class RouteSummary:
    route_id: str
    duration_seconds: int
    total_miles: float
    low_miles: float
    moderate_miles: float
    high_miles: float
    severe_miles: float
    no_travel_miles: float
    average_risk: float


def segment_risk(start: RiskClass, end: RiskClass) -> RiskClass:
    return worse_risk(start, end)


def summarize_route(
    route_id: str,
    checkpoints: list[CheckpointRisk],
    duration_seconds: int,
) -> RouteSummary:
    if len(checkpoints) < 2:
        raise ValueError("at least two checkpoints are required")

    miles_by_risk: dict[RiskClass, float] = {
        "low": 0.0,
        "moderate": 0.0,
        "high": 0.0,
        "severe": 0.0,
        "no_travel": 0.0,
    }
    weighted_score = 0.0

    for start, end in zip(checkpoints, checkpoints[1:]):
        segment_miles = end.mile - start.mile
        if segment_miles < 0:
            raise ValueError("checkpoint miles must be non-decreasing")
        risk = segment_risk(start.risk, end.risk)
        miles_by_risk[risk] += segment_miles
        weighted_score += segment_miles * RISK_SCORE[risk]

    total_miles = checkpoints[-1].mile - checkpoints[0].mile
    average_risk = weighted_score / total_miles if total_miles else 0.0

    return RouteSummary(
        route_id=route_id,
        duration_seconds=duration_seconds,
        total_miles=total_miles,
        low_miles=miles_by_risk["low"],
        moderate_miles=miles_by_risk["moderate"],
        high_miles=miles_by_risk["high"],
        severe_miles=miles_by_risk["severe"],
        no_travel_miles=miles_by_risk["no_travel"],
        average_risk=average_risk,
    )


def rank_routes(routes: list[RouteSummary]) -> list[RouteSummary]:
    return sorted(
        routes,
        key=lambda route: (
            route.no_travel_miles,
            route.severe_miles,
            route.high_miles,
            route.average_risk,
            route.duration_seconds,
        ),
    )
