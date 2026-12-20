"""Forecast-window limits and the Open-Meteo day count needed for a trip.

Arrival must stay within 15 days. The weather request may ask for 16 days so
interpolation still has a sample after a late ETA.
"""

from datetime import datetime, timedelta, timezone

MAX_FORECAST_DAYS = 15
MAX_FORECAST_REQUEST_DAYS = 16
MAX_DEPARTURE_DAYS = 14
FORECAST_LIMIT_MESSAGE = (
    "The trip must finish within 15 days from now. "
    "Weather outside that window can be inaccurate."
)
DEPARTURE_LIMIT_MESSAGE = "Departure must be within 14 days from now."


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _needed_sample_time(end: datetime) -> datetime:
    last = _as_utc(end)
    hour = last.replace(minute=0, second=0, microsecond=0)
    if hour < last:
        return hour + timedelta(hours=1)
    return hour


def forecast_days_for(end: datetime, now: datetime) -> int:
    start = _as_utc(now).replace(hour=0, minute=0, second=0, microsecond=0)
    needed = _needed_sample_time(end)
    days = (needed.date() - start.date()).days + 1
    return max(1, min(MAX_FORECAST_REQUEST_DAYS, days))


def departure_limit(now: datetime) -> datetime:
    return _as_utc(now) + timedelta(days=MAX_DEPARTURE_DAYS)


def arrival_limit(now: datetime) -> datetime:
    return _as_utc(now) + timedelta(days=MAX_FORECAST_DAYS)
