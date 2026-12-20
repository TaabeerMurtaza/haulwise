"""Look up an IANA timezone from Open-Meteo for origin-local departure times."""

import requests

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
RETRY_STATUSES = {429, 500, 502, 503, 504}


def timezone_name(lat: float, lon: float) -> str:
    last_error: Exception | None = None
    for _attempt in range(2):
        try:
            response = requests.get(
                OPEN_METEO_URL,
                params={
                    "latitude": lat,
                    "longitude": lon,
                    "timezone": "auto",
                    "forecast_days": 1,
                },
                timeout=20,
            )
            if response.status_code in RETRY_STATUSES:
                last_error = requests.HTTPError(response=response)
                continue
            response.raise_for_status()
            timezone = response.json().get("timezone")
            if not timezone:
                raise RuntimeError("weather service did not return a timezone")
            return timezone
        except RuntimeError:
            raise
        except (requests.RequestException, ValueError, TypeError, AttributeError) as exc:
            last_error = exc
    raise RuntimeError("weather service failed") from last_error
