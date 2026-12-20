"""Photon place search and reverse labels for the trip form."""

from dataclasses import dataclass

import requests

PHOTON_SEARCH_URL = "https://photon.komoot.io/api/"
PHOTON_REVERSE_URL = "https://photon.komoot.io/reverse"
PHOTON_HEADERS = {"User-Agent": "Haulwise/1.0"}
MIN_QUERY_LENGTH = 3
RESULT_LIMIT = 5
LABEL_KEYS = ("name", "street", "city", "state", "country")


class PlaceSearchError(Exception):
    pass


@dataclass(frozen=True)
class PlaceSuggestion:
    label: str
    lat: float
    lon: float


def _label(properties: dict) -> str:
    parts: list[str] = []
    for key in LABEL_KEYS:
        value = properties.get(key)
        if value and value not in parts:
            parts.append(str(value))
    return ", ".join(parts) if parts else "Unknown place"


def _suggestion(feature: dict) -> PlaceSuggestion:
    lon, lat = feature["geometry"]["coordinates"]
    return PlaceSuggestion(
        label=_label(feature.get("properties") or {}),
        lat=float(lat),
        lon=float(lon),
    )


def _get(url: str, params: dict) -> dict:
    try:
        response = requests.get(
            url,
            params=params,
            headers=PHOTON_HEADERS,
            timeout=10,
        )
        response.raise_for_status()
        return response.json()
    except Exception as exc:
        raise PlaceSearchError("Place search failed") from exc


def search_places(query: str) -> list[PlaceSuggestion]:
    cleaned = query.strip()
    if len(cleaned) < MIN_QUERY_LENGTH:
        return []

    payload = _get(
        PHOTON_SEARCH_URL,
        {"q": cleaned, "limit": RESULT_LIMIT, "lang": "en"},
    )
    results: list[PlaceSuggestion] = []
    for feature in payload.get("features") or []:
        try:
            results.append(_suggestion(feature))
        except (KeyError, TypeError, ValueError):
            continue
    return results


def reverse_place(lat: float, lon: float) -> PlaceSuggestion:
    payload = _get(
        PHOTON_REVERSE_URL,
        {"lat": lat, "lon": lon, "lang": "en"},
    )
    features = payload.get("features") or []
    if not features:
        return PlaceSuggestion(label="Current location", lat=lat, lon=lon)
    suggestion = _suggestion(features[0])
    return PlaceSuggestion(label=suggestion.label, lat=lat, lon=lon)
