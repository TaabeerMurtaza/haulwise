from unittest.mock import Mock, patch

import pytest

from apps.routing.directions import fetch_routes, routes_are_duplicates
from apps.routing.geocode import GeocodeError, geocode


def _route(distance_miles: float, duration_seconds: float, coordinates: list[list[float]]):
    return {
        "distance": distance_miles * 1609.344,
        "duration": duration_seconds,
        "geometry": {"type": "LineString", "coordinates": coordinates},
        "legs": [{"steps": []}],
    }


CHICAGO = [-87.6298, 41.8781]
DALLAS = [-96.7970, 32.7767]
ROUTE_A = [CHICAGO, [-90.0, 38.0], DALLAS]
ROUTE_B = [CHICAGO, [-88.0, 39.5], DALLAS]
ROUTE_C = [CHICAGO, [-94.0, 36.0], DALLAS]


def test_geocode_returns_place_from_mapbox():
    response = Mock()
    response.raise_for_status.return_value = None
    response.json.return_value = {
        "features": [
            {
                "place_name": "Chicago, Illinois, United States",
                "center": [-87.6298, 41.8781],
                "relevance": 1,
            }
        ]
    }

    with patch("apps.routing.geocode.requests.get", return_value=response):
        place = geocode("Chicago, IL")

    assert place.label == "Chicago, Illinois, United States"
    assert place.lon == -87.6298
    assert place.lat == 41.8781


def test_geocode_raises_when_no_match():
    response = Mock()
    response.raise_for_status.return_value = None
    response.json.return_value = {"features": []}

    with patch("apps.routing.geocode.requests.get", return_value=response):
        with pytest.raises(GeocodeError):
            geocode("not-a-real-place")


def test_geocode_rejects_weak_nonsense_match():
    response = Mock()
    response.raise_for_status.return_value = None
    response.json.return_value = {
        "features": [
            {
                "place_name": "Plače 123, 5270 Ajdovščina, Slovenia",
                "center": [13.909, 45.887],
                "relevance": 0.4,
            }
        ]
    }

    with patch("apps.routing.geocode.requests.get", return_value=response):
        with pytest.raises(GeocodeError, match="No geocoding match for zzzz-not-a-place-123"):
            geocode("zzzz-not-a-place-123")


def test_geocode_accepts_chicago_when_relevance_is_low_but_tokens_match():
    response = Mock()
    response.raise_for_status.return_value = None
    response.json.return_value = {
        "features": [
            {
                "place_name": "Chicago, Illinois, United States",
                "center": [-87.6298, 41.8781],
                "relevance": 0.5,
            }
        ]
    }

    with patch("apps.routing.geocode.requests.get", return_value=response):
        place = geocode("Chicago, IL")

    assert place.label == "Chicago, Illinois, United States"
    assert place.lon == -87.6298
    assert place.lat == 41.8781


def test_duplicate_routes_are_detected():
    left = {"distance_miles": 100.0, "coordinates": ROUTE_A}
    right = {"distance_miles": 100.5, "coordinates": ROUTE_A}

    assert routes_are_duplicates(left, right) is True


def test_fetch_routes_keeps_three_mapbox_alternatives():
    response = Mock()
    response.raise_for_status.return_value = None
    response.json.return_value = {
        "code": "Ok",
        "routes": [
            _route(900, 50000, ROUTE_A),
            _route(920, 51000, ROUTE_B),
            _route(940, 53000, ROUTE_C),
        ],
    }

    with patch("apps.routing.directions.requests.get", return_value=response):
        routes = fetch_routes((-87.6298, 41.8781), (-96.7970, 32.7767))

    assert len(routes) == 3
    assert routes[0].distance_miles == pytest.approx(900)


def test_fetch_routes_requests_fallback_when_mapbox_returns_one_route():
    primary = Mock()
    primary.raise_for_status.return_value = None
    primary.json.return_value = {
        "code": "Ok",
        "routes": [_route(900, 50000, ROUTE_A)],
    }
    fallback = Mock()
    fallback.raise_for_status.return_value = None
    fallback.json.return_value = {
        "code": "Ok",
        "routes": [_route(930, 52000, ROUTE_B)],
    }
    via = Mock()
    via.raise_for_status.return_value = None
    via.json.return_value = {
        "code": "Ok",
        "routes": [_route(950, 54000, ROUTE_C)],
    }

    with patch(
        "apps.routing.directions.requests.get",
        side_effect=[primary, fallback, via, via],
    ):
        routes = fetch_routes((-87.6298, 41.8781), (-96.7970, 32.7767))

    assert len(routes) == 3
