import type { ApiError, PlanRequest, PlanResponse } from "./types";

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
