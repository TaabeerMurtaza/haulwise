"""Fetch hourly Open-Meteo weather for route checkpoints and the corridor.

Requests use mph and inches. precipitation_unit=inch also returns snowfall in
inches. Gusts are folded into effective wind before classification.
"""

from datetime import datetime, timezone

import requests

from apps.risk.classify import effective_wind_mph
from apps.routing.geometry import Coord
from apps.weather.horizon import MAX_FORECAST_REQUEST_DAYS
from apps.weather.interpolate import HourlySeries

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
CHUNK_SIZE = 80
HOURLY_FIELDS = (
    "wind_speed_10m",
    "wind_gusts_10m",
    "rain",
    "showers",
    "snowfall",
)


def _parse_time(value: str) -> datetime:
    parsed = datetime.fromisoformat(value)
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _as_series(payload: dict) -> HourlySeries:
    hourly = payload["hourly"]
    times = [_parse_time(value) for value in hourly["time"]]
    wind = []
    rain = []
    snow = []
    for index in range(len(times)):
        sustained = float(hourly["wind_speed_10m"][index] or 0)
        gust = hourly.get("wind_gusts_10m", [None] * len(times))[index]
        gust_value = None if gust is None else float(gust)
        wind.append(effective_wind_mph(sustained, gust_value))
        rain.append(
            float(hourly.get("rain", [0] * len(times))[index] or 0)
            + float(hourly.get("showers", [0] * len(times))[index] or 0)
        )
        snow.append(float(hourly.get("snowfall", [0] * len(times))[index] or 0))
    return HourlySeries(times=times, wind_mph=wind, rain_in_hr=rain, snow_in_hr=snow)


def _post(coords: list[Coord], forecast_days: int) -> list[dict]:
    body = {
        "latitude": ",".join(str(lat) for _lon, lat in coords),
        "longitude": ",".join(str(lon) for lon, _lat in coords),
        "hourly": ",".join(HOURLY_FIELDS),
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "forecast_days": forecast_days,
        "timezone": "GMT",
    }
    last_error: Exception | None = None
    for _attempt in range(2):
        try:
            response = requests.post(OPEN_METEO_URL, data=body, timeout=30)
            if response.status_code in {429, 500, 502, 503, 504}:
                last_error = requests.HTTPError(response=response)
                continue
            response.raise_for_status()
            payload = response.json()
            if isinstance(payload, dict):
                return [payload]
            return payload
        except requests.RequestException as exc:
            last_error = exc
    raise RuntimeError("weather service request failed") from last_error


def fetch_hourly(coords: list[Coord], forecast_days: int = 3) -> list[HourlySeries]:
    if not coords:
        return []

    days = max(1, min(MAX_FORECAST_REQUEST_DAYS, int(forecast_days)))
    series: list[HourlySeries] = []
    for start in range(0, len(coords), CHUNK_SIZE):
        chunk = coords[start : start + CHUNK_SIZE]
        payloads = _post(chunk, days)
        if len(payloads) != len(chunk):
            raise RuntimeError("weather service returned an unexpected location count")
        series.extend(_as_series(payload) for payload in payloads)
    return series
