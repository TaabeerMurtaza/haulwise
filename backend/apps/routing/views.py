from rest_framework.decorators import api_view
from rest_framework.request import Request
from rest_framework.response import Response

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
