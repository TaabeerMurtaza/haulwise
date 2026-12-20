"""Classify checkpoint weather and apply load overrides.

Wind uses the higher of sustained speed and gusts. Rain and snow tables share
endpoints; the next band starts at each shared value, so 1.00 in/hr rain and
3.0 in/hr snow stay Severe. Load rules apply only to wind.
"""

from typing import Literal

RiskClass = Literal["low", "moderate", "high", "severe", "no_travel"]

RISK_RANK: dict[RiskClass, int] = {
    "low": 0,
    "moderate": 1,
    "high": 2,
    "severe": 3,
    "no_travel": 4,
}


def _require_non_negative(value: float, name: str) -> None:
    if value < 0:
        raise ValueError(f"{name} must be non-negative")


def classify_wind(mph: float) -> RiskClass:
    _require_non_negative(mph, "wind speed")
    if mph < 25:
        return "low"
    if mph < 35:
        return "moderate"
    if mph < 45:
        return "high"
    if mph < 55:
        return "severe"
    return "no_travel"


def classify_rain(inches_per_hour: float) -> RiskClass:
    _require_non_negative(inches_per_hour, "rain rate")
    if inches_per_hour < 0.10:
        return "low"
    if inches_per_hour < 0.25:
        return "moderate"
    if inches_per_hour < 0.50:
        return "high"
    if inches_per_hour <= 1.00:
        return "severe"
    return "no_travel"


def classify_snow(inches_per_hour: float) -> RiskClass:
    _require_non_negative(inches_per_hour, "snow rate")
    if inches_per_hour < 0.5:
        return "low"
    if inches_per_hour < 1.0:
        return "moderate"
    if inches_per_hour < 2.0:
        return "high"
    if inches_per_hour <= 3.0:
        return "severe"
    return "no_travel"


def effective_wind_mph(sustained_mph: float, gust_mph: float | None) -> float:
    _require_non_negative(sustained_mph, "sustained wind")
    if gust_mph is None:
        return sustained_mph
    _require_non_negative(gust_mph, "wind gust")
    return max(sustained_mph, gust_mph)


def apply_load_rules(wind_class: RiskClass, wind_mph: float, load_lb: float) -> RiskClass:
    _require_non_negative(wind_mph, "wind speed")
    _require_non_negative(load_lb, "load weight")
    if wind_mph >= 55:
        return "no_travel"
    if 45 <= wind_mph < 55 and load_lb > 30000:
        return "no_travel"
    if 35 <= wind_mph < 45 and load_lb > 40000:
        return "severe"
    return wind_class


def worse_risk(left: RiskClass, right: RiskClass) -> RiskClass:
    return left if RISK_RANK[left] >= RISK_RANK[right] else right


def checkpoint_risk(
    wind_mph: float,
    rain_in_hr: float,
    snow_in_hr: float,
    load_lb: float,
) -> RiskClass:
    wind_class = apply_load_rules(classify_wind(wind_mph), wind_mph, load_lb)
    rain_class = classify_rain(rain_in_hr)
    snow_class = classify_snow(snow_in_hr)
    return worse_risk(wind_class, worse_risk(rain_class, snow_class))
