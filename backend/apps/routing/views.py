"""HTTP views for plan, heatmap, place search, and health.

PlanError and PlaceSearchError become JSON bodies. Expected failures never
return Django HTML.
"""

from rest_framework.decorators import api_view
from rest_framework.request import Request
from rest_framework.response import Response

from apps.routing.places import PlaceSearchError, reverse_place, search_places
from apps.routing.planner import PlanError, build_heatmap, build_plan


def _error_response(exc: PlanError) -> Response:
    body = {"error": exc.message}
    if exc.fields:
        body["fields"] = exc.fields
    return Response(body, status=exc.status)


@api_view(["GET"])
def health(_request: Request) -> Response:
    return Response({"ok": True})


@api_view(["POST"])
def plan(request: Request) -> Response:
    try:
        return Response(build_plan(request.data))
    except PlanError as exc:
        return _error_response(exc)


@api_view(["POST"])
def heatmap(request: Request) -> Response:
    try:
        return Response(build_heatmap(request.data))
    except PlanError as exc:
        return _error_response(exc)


@api_view(["GET"])
def places(request: Request) -> Response:
    try:
        results = search_places(str(request.query_params.get("q") or ""))
    except PlaceSearchError as exc:
        return Response({"error": str(exc)}, status=502)
    return Response(
        {
            "results": [
                {"label": place.label, "lat": place.lat, "lon": place.lon}
                for place in results
            ]
        }
    )


@api_view(["GET"])
def places_reverse(request: Request) -> Response:
    try:
        lat = float(request.query_params.get("lat"))
        lon = float(request.query_params.get("lon"))
    except (TypeError, ValueError):
        return Response(
            {"error": "lat and lon are required", "fields": {"location": "invalid"}},
            status=400,
        )

    try:
        place = reverse_place(lat, lon)
    except PlaceSearchError as exc:
        return Response({"error": str(exc)}, status=502)
    return Response({"label": place.label, "lat": place.lat, "lon": place.lon})
