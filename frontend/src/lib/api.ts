import type {
  ApiError,
  HeatmapRequest,
  HeatmapResponse,
  PlaceSuggestion,
  PlanRequest,
  PlanResponse,
} from "./types";

export async function searchPlaces(
  query: string,
  signal?: AbortSignal,
): Promise<PlaceSuggestion[]> {
  const response = await fetch(`/api/places?q=${encodeURIComponent(query)}`, {
    signal,
  });
  const body = (await response.json()) as
    | { results: PlaceSuggestion[] }
    | ApiError;
  if (!response.ok) {
    const message =
      "error" in body && body.error ? body.error : "Unable to search places.";
    throw new Error(message);
  }
  return "results" in body ? body.results : [];
}

export async function reversePlace(
  lat: number,
  lon: number,
): Promise<PlaceSuggestion> {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
  });
  const response = await fetch(`/api/places/reverse?${params.toString()}`);
  const body = (await response.json()) as PlaceSuggestion | ApiError;
  if (!response.ok) {
    const message =
      "error" in body && body.error
        ? body.error
        : "Unable to look up this location.";
    throw new Error(message);
  }
  return body as PlaceSuggestion;
}

export async function requestPlan(payload: PlanRequest): Promise<PlanResponse> {
  const response = await fetch("/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const body = (await response.json()) as PlanResponse | ApiError;
  if (!response.ok) {
    const message =
      "error" in body && body.error ? body.error : "Unable to plan this trip.";
    throw new Error(message);
  }

  return body as PlanResponse;
}

export async function requestHeatmap(
  payload: HeatmapRequest,
): Promise<HeatmapResponse> {
  const response = await fetch("/api/heatmap", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const body = (await response.json()) as HeatmapResponse | ApiError;
  if (!response.ok) {
    const message =
      "error" in body && body.error
        ? body.error
        : "Unable to load the corridor heatmap.";
    throw new Error(message);
  }

  return body as HeatmapResponse;
}
