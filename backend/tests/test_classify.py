import pytest

from apps.risk.classify import (
    apply_load_rules,
    checkpoint_risk,
    classify_rain,
    classify_snow,
    classify_wind,
    effective_wind_mph,
)


@pytest.mark.parametrize(
    ("mph", "expected"),
    [
        (0, "low"),
        (24.9, "low"),
        (25, "moderate"),
        (34.9, "moderate"),
        (35, "high"),
        (44.9, "high"),
        (45, "severe"),
        (54.9, "severe"),
        (55, "no_travel"),
        (70, "no_travel"),
    ],
)
def test_classify_wind_bands(mph, expected):
    assert classify_wind(mph) == expected


@pytest.mark.parametrize(
    ("rate", "expected"),
    [
        (0, "low"),
        (0.099, "low"),
        (0.10, "moderate"),
        (0.249, "moderate"),
        (0.25, "high"),
        (0.499, "high"),
        (0.50, "severe"),
        (1.00, "severe"),
        (1.01, "no_travel"),
    ],
)
def test_classify_rain_bands(rate, expected):
    assert classify_rain(rate) == expected


@pytest.mark.parametrize(
    ("rate", "expected"),
    [
        (0, "low"),
        (0.49, "low"),
        (0.5, "moderate"),
        (0.99, "moderate"),
        (1.0, "high"),
        (1.99, "high"),
        (2.0, "severe"),
        (3.0, "severe"),
        (3.01, "no_travel"),
    ],
)
def test_classify_snow_bands(rate, expected):
    assert classify_snow(rate) == expected


def test_effective_wind_uses_higher_of_sustained_and_gust():
    assert effective_wind_mph(20, 32) == 32
    assert effective_wind_mph(28, 22) == 28
    assert effective_wind_mph(18, None) == 18


def test_load_does_not_override_severe_wind_at_or_below_30000():
    assert apply_load_rules("severe", 50, 30000) == "severe"


def test_load_overrides_severe_wind_above_30000_to_no_travel():
    assert apply_load_rules("severe", 50, 30001) == "no_travel"


def test_load_does_not_override_high_wind_at_or_below_40000():
    assert apply_load_rules("high", 40, 40000) == "high"


def test_load_overrides_high_wind_above_40000_to_severe():
    assert apply_load_rules("high", 40, 40001) == "severe"


def test_fifty_five_mph_is_no_travel_for_any_load():
    assert apply_load_rules("no_travel", 55, 1000) == "no_travel"


def test_checkpoint_risk_uses_worst_hazard():
    assert checkpoint_risk(10, 0.30, 0.0, 20000) == "high"


def test_checkpoint_risk_applies_load_before_comparing_hazards():
    assert checkpoint_risk(40, 0.0, 0.0, 41000) == "severe"


def test_negative_weather_values_are_rejected():
    with pytest.raises(ValueError):
        classify_wind(-1)
    with pytest.raises(ValueError):
        classify_rain(-0.01)
    with pytest.raises(ValueError):
        classify_snow(-0.1)
