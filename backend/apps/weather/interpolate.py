"""Interpolate hourly weather to a checkpoint arrival time.

Times outside the series raise ValueError. The planner turns that into a JSON
502 instead of reusing the first or last hour.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone


@dataclass(frozen=True)
class HourlySeries:
    times: list[datetime]
    wind_mph: list[float]
    rain_in_hr: list[float]
    snow_in_hr: list[float]


@dataclass(frozen=True)
class WeatherAtTime:
    wind_mph: float
    rain_in_hr: float
    snow_in_hr: float


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _lerp(start: float, end: float, fraction: float) -> float:
    return start + (end - start) * fraction


def weather_at(series: HourlySeries, when: datetime) -> WeatherAtTime:
    if not series.times:
        raise ValueError("hourly series is empty")

    target = _as_utc(when)
    times = [_as_utc(item) for item in series.times]

    if target < times[0] or target > times[-1]:
        raise ValueError("weather is unavailable for the requested time")
    if target == times[0]:
        return WeatherAtTime(series.wind_mph[0], series.rain_in_hr[0], series.snow_in_hr[0])
    if target == times[-1]:
        return WeatherAtTime(
            series.wind_mph[-1], series.rain_in_hr[-1], series.snow_in_hr[-1]
        )

    for index in range(1, len(times)):
        start = times[index - 1]
        end = times[index]
        if start <= target <= end:
            span = (end - start).total_seconds()
            fraction = 0 if span == 0 else (target - start).total_seconds() / span
            return WeatherAtTime(
                wind_mph=_lerp(series.wind_mph[index - 1], series.wind_mph[index], fraction),
                rain_in_hr=_lerp(
                    series.rain_in_hr[index - 1], series.rain_in_hr[index], fraction
                ),
                snow_in_hr=_lerp(
                    series.snow_in_hr[index - 1], series.snow_in_hr[index], fraction
                ),
            )

    raise ValueError("unable to interpolate weather for the requested time")


def hours_between(start: datetime, end: datetime) -> list[datetime]:
    cursor = _as_utc(start).replace(minute=0, second=0, microsecond=0)
    last = _as_utc(end)
    last_hour = last.replace(minute=0, second=0, microsecond=0)
    if last_hour < last:
        last_hour += timedelta(hours=1)
    hours: list[datetime] = []
    while cursor <= last_hour:
        hours.append(cursor)
        cursor += timedelta(hours=1)
    return hours
