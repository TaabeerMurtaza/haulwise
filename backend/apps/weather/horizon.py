from datetime import datetime, timedelta, timezone

MAX_FORECAST_DAYS = 15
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


def forecast_days_for(end: datetime, now: datetime) -> int:
    start = _as_utc(now).replace(hour=0, minute=0, second=0, microsecond=0)
    last = _as_utc(end)
    days = (last.date() - start.date()).days + 1
    return max(1, min(MAX_FORECAST_DAYS, days))


def departure_limit(now: datetime) -> datetime:
    return _as_utc(now) + timedelta(days=MAX_DEPARTURE_DAYS)


def arrival_limit(now: datetime) -> datetime:
    return _as_utc(now) + timedelta(days=MAX_FORECAST_DAYS)
