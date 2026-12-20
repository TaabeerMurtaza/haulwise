from datetime import datetime, timezone
from unittest.mock import Mock, patch

import pytest
import requests

from apps.weather.client import fetch_hourly
from apps.weather.interpolate import HourlySeries, hours_between, weather_at
from apps.weather.timezone import timezone_name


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


def test_fetch_hourly_requests_sixteen_forecast_days():
    payload = [
        {
            "hourly": {
                "time": ["2026-12-20T08:00"],
                "wind_speed_10m": [12.0],
                "wind_gusts_10m": [20.0],
                "rain": [0.0],
                "showers": [0.0],
                "snowfall": [0.0],
            }
        }
    ]
    response = Mock()
    response.status_code = 200
    response.raise_for_status.return_value = None
    response.json.return_value = payload

    with patch("apps.weather.client.requests.post", return_value=response) as post:
        fetch_hourly([(-87.63, 41.88)], forecast_days=16)

    assert post.call_args.kwargs["data"]["forecast_days"] == 16


def _timezone_response(status_code: int, timezone: str | None = "America/Denver"):
    response = Mock()
    response.status_code = status_code
    if status_code >= 400:
        response.raise_for_status.side_effect = requests.HTTPError(response=response)
    else:
        response.raise_for_status.return_value = None
    response.json.return_value = {"timezone": timezone}
    return response


def test_timezone_name_retries_after_429():
    limited = _timezone_response(429)
    ok = _timezone_response(200)

    with patch("apps.weather.timezone.requests.get", side_effect=[limited, ok]) as get:
        name = timezone_name(41.14, -104.82)

    assert name == "America/Denver"
    assert get.call_count == 2


def test_timezone_name_raises_after_retrying_429():
    limited = _timezone_response(429)

    with patch("apps.weather.timezone.requests.get", return_value=limited) as get:
        with pytest.raises(RuntimeError, match="weather service failed"):
            timezone_name(41.14, -104.82)

    assert get.call_count == 2


def test_hours_between_covers_the_full_end_instant():
    start = datetime(2026, 12, 22, 13, 0, tzinfo=timezone.utc)
    end = datetime(2026, 12, 22, 14, 57, tzinfo=timezone.utc)

    hours = hours_between(start, end)

    assert hours[0] == start
    assert hours[-1] == datetime(2026, 12, 22, 15, 0, tzinfo=timezone.utc)
