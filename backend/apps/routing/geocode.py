"""Geocode a typed place name with Mapbox and reject weak matches.

A feature is accepted when relevance is at least 0.8, or when every query token
of length 4 or more appears in the returned place name.
"""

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
    if not _is_acceptable_match(query, feature):
        raise GeocodeError(f"No geocoding match for {query}")

    lon, lat = feature["center"]
    return Place(label=feature.get("place_name") or query, lon=float(lon), lat=float(lat))


def _is_acceptable_match(query: str, feature: dict) -> bool:
    relevance = feature.get("relevance")
    if relevance is not None and float(relevance) >= 0.8:
        return True

    place_name = (feature.get("place_name") or "").lower()
    tokens = [token.strip(".,;:!?()[]{}\"'") for token in query.split()]
    return all(token.lower() in place_name for token in tokens if len(token) >= 4)
