from dataclasses import dataclass
from urllib.parse import quote

import requests
from django.conf import settings

MAPBOX_GEOCODE_URL = "https://api.mapbox.com/geocoding/v5/mapbox.places/{query}.json"


class GeocodeError(Exception):
    pass


@dataclass(frozen=True)
class Place:
    label: str
    lon: float
    lat: float


def geocode(query: str) -> Place:
    token = settings.MAPBOX_ACCESS_TOKEN
    if not token:
        raise GeocodeError("Mapbox access token is not configured")

    response = requests.get(
        MAPBOX_GEOCODE_URL.format(query=quote(query)),
        params={"access_token": token, "limit": 1},
        timeout=20,
    )
    response.raise_for_status()
    features = response.json().get("features") or []
    if not features:
        raise GeocodeError(f"No geocoding match for {query}")

    feature = features[0]
    lon, lat = feature["center"]
    return Place(label=feature.get("place_name") or query, lon=float(lon), lat=float(lat))
