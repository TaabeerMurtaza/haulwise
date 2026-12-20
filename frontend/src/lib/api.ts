/** Browser API helpers. HTML or empty error bodies use the fallback messages. */

import type {
  ApiError,
  HeatmapRequest,
  HeatmapResponse,
  PlaceSuggestion,
  PlanRequest,
  PlanResponse,
} from "./types";

async function readJson<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function errorMessage(body: unknown, fallback: string): string {
  if (
    body &&
    typeof body === "object" &&
    "error" in body &&
    typeof (body as ApiError).error === "string" &&
    (body as ApiError).error
  ) {
    return (body as ApiError).error;
  }
  return fallback;
}

export async function searchPlaces(
  query: string,
  signal?: AbortSignal,
): Promise<PlaceSuggestion[]> {
  const response = await fetch(`/api/places?q=${encodeURIComponent(query)}`, {
    signal,
  });
  const body = await readJson<{ results: PlaceSuggestion[] } | ApiError>(
    response,
  );
  if (!response.ok) {
    throw new Error(errorMessage(body, "Unable to search places."));
  }
  if (!body) {
    throw new Error("Unable to search places.");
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
  const body = await readJson<PlaceSuggestion | ApiError>(response);
  if (!response.ok) {
    throw new Error(errorMessage(body, "Unable to look up this location."));
  }
  if (!body) {
    throw new Error("Unable to look up this location.");
  }
  return body as PlaceSuggestion;
}

export async function requestPlan(payload: PlanRequest): Promise<PlanResponse> {
  const response = await fetch("/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const body = await readJson<PlanResponse | ApiError>(response);
  if (!response.ok) {
    throw new Error(errorMessage(body, "Unable to plan this trip."));
  }
  if (!body) {
    throw new Error("Unable to plan this trip.");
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

  const body = await readJson<HeatmapResponse | ApiError>(response);
  if (!response.ok) {
    throw new Error(errorMessage(body, "Unable to load the corridor heatmap."));
  }
  if (!body) {
    throw new Error("Unable to load the corridor heatmap.");
  }

  return body as HeatmapResponse;
}
