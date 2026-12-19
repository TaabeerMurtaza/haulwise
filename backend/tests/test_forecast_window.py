from datetime import datetime, timedelta, timezone

from apps.weather.horizon import forecast_days_for


def test_forecast_days_covers_the_trip_end_date():
    now = datetime(2026, 12, 19, 15, tzinfo=timezone.utc)
    end = datetime(2026, 12, 22, 23, tzinfo=timezone.utc)

    assert forecast_days_for(end, now) == 4


def test_forecast_days_caps_at_sixteen():
    now = datetime(2026, 12, 19, 15, tzinfo=timezone.utc)
    end = now + timedelta(days=20)

    assert forecast_days_for(end, now) == 16


def test_forecast_days_requests_next_day_when_end_is_2330():
    now = datetime(2026, 12, 19, 15, tzinfo=timezone.utc)
    end = datetime(2026, 12, 22, 23, 30, tzinfo=timezone.utc)

    assert forecast_days_for(end, now) == 5


def test_forecast_days_covers_end_on_last_allowed_arrival_date():
    now = datetime(2026, 12, 19, 15, tzinfo=timezone.utc)
    end = datetime(2027, 1, 3, 14, 30, tzinfo=timezone.utc)

    assert forecast_days_for(end, now) == 16
