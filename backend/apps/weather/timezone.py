import requests

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"


def timezone_name(lat: float, lon: float) -> str:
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
        response.raise_for_status()
        timezone = response.json().get("timezone")
    except (requests.RequestException, ValueError, TypeError, AttributeError) as exc:
        raise RuntimeError("weather service failed") from exc
    if not timezone:
        raise RuntimeError("weather service did not return a timezone")
    return timezone
