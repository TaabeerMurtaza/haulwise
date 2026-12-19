from datetime import datetime, timezone
from unittest.mock import Mock, patch

import pytest

from apps.weather.client import fetch_hourly
from apps.weather.interpolate import HourlySeries, weather_at


SERIES = HourlySeries(
    times=[
        datetime(2026, 12, 20, 8, tzinfo=timezone.utc),
        datetime(2026, 12, 20, 9, tzinfo=timezone.utc),
    ],
    wind_mph=[10, 20],
    rain_in_hr=[0.0, 0.2],
    snow_in_hr=[0.0, 0.4],
)


def test_weather_at_exact_hour_returns_that_hour():
    weather = weather_at(SERIES, datetime(2026, 12, 20, 8, tzinfo=timezone.utc))

    assert weather.wind_mph == 10
    assert weather.rain_in_hr == 0.0
    assert weather.snow_in_hr == 0.0


def test_weather_at_midpoint_interpolates_linearly():
    weather = weather_at(SERIES, datetime(2026, 12, 20, 8, 30, tzinfo=timezone.utc))

    assert weather.wind_mph == 15
    assert weather.rain_in_hr == 0.1
    assert weather.snow_in_hr == 0.2


def test_weather_at_rejects_time_before_series():
    with pytest.raises(ValueError, match="weather is unavailable for the requested time"):
        weather_at(SERIES, datetime(2026, 12, 20, 7, tzinfo=timezone.utc))


def test_weather_at_rejects_time_after_series():
    with pytest.raises(ValueError, match="weather is unavailable for the requested time"):
        weather_at(SERIES, datetime(2026, 12, 20, 10, tzinfo=timezone.utc))


def test_fetch_hourly_normalizes_open_meteo_payload():
    payload = [
        {
            "hourly": {
                "time": ["2026-12-20T08:00", "2026-12-20T09:00"],
                "wind_speed_10m": [12.0, 18.0],
                "wind_gusts_10m": [20.0, 16.0],
                "rain": [0.05, 0.00],
                "showers": [0.05, 0.10],
                "snowfall": [0.0, 0.5],
            }
        }
    ]
    response = Mock()
    response.raise_for_status.return_value = None
    response.json.return_value = payload

    with patch("apps.weather.client.requests.post", return_value=response) as post:
        series_list = fetch_hourly([(-87.63, 41.88)], forecast_days=6)

    assert post.called
    assert post.call_args.kwargs["data"]["forecast_days"] == 6
    series = series_list[0]
    assert series.wind_mph == [20.0, 18.0]
    assert series.rain_in_hr == [0.10, 0.10]
    assert series.snow_in_hr == [0.0, 0.5]
