from unittest.mock import Mock, patch

from rest_framework.test import APIClient


PHOTON_SEARCH = {
    "features": [
        {
            "properties": {
                "name": "Chicago",
                "state": "Illinois",
                "country": "United States",
            },
            "geometry": {"coordinates": [-87.6244212, 41.8755616]},
        }
    ]
}

PHOTON_REVERSE = {
    "features": [
        {
            "properties": {
                "name": "Intelligentsia Coffee",
                "street": "West Jackson Boulevard",
                "city": "Chicago",
                "state": "IL",
                "country": "United States",
            },
            "geometry": {"coordinates": [-87.629635, 41.8780428]},
        }
    ]
}


def test_place_search_returns_labeled_results():
    client = APIClient()
    response_mock = Mock()
    response_mock.json.return_value = PHOTON_SEARCH
    response_mock.raise_for_status.return_value = None

    with patch("apps.routing.places.requests.get", return_value=response_mock) as get:
        response = client.get("/api/places", {"q": "Chicago"})

    assert response.status_code == 200
    assert response.json() == {
        "results": [
            {
                "label": "Chicago, Illinois, United States",
                "lat": 41.8755616,
                "lon": -87.6244212,
            }
        ]
    }
    get.assert_called_once()


def test_short_place_search_returns_no_results_without_calling_photon():
    client = APIClient()

    with patch("apps.routing.places.requests.get") as get:
        response = client.get("/api/places", {"q": "Ch"})

    assert response.status_code == 200
    assert response.json() == {"results": []}
    get.assert_not_called()


def test_place_reverse_returns_a_label():
    client = APIClient()
    response_mock = Mock()
    response_mock.json.return_value = PHOTON_REVERSE
    response_mock.raise_for_status.return_value = None

    with patch("apps.routing.places.requests.get", return_value=response_mock):
        response = client.get(
            "/api/places/reverse",
            {"lat": "41.8781", "lon": "-87.6298"},
        )

    assert response.status_code == 200
    assert response.json() == {
        "label": "Intelligentsia Coffee, West Jackson Boulevard, Chicago, IL, United States",
        "lat": 41.8781,
        "lon": -87.6298,
    }


def test_place_search_returns_502_when_photon_fails():
    client = APIClient()

    with patch(
        "apps.routing.places.requests.get",
        side_effect=Exception("photon down"),
    ):
        response = client.get("/api/places", {"q": "Chicago"})

    assert response.status_code == 502
    assert response.json()["error"] == "Place search failed"
