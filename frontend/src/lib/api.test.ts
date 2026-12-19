import { afterEach, describe, expect, it, vi } from "vitest";
import {
  requestHeatmap,
  requestPlan,
  reversePlace,
  searchPlaces,
} from "./api";
import type { HeatmapRequest, PlanRequest } from "./types";

const PLAN_REQUEST: PlanRequest = {
  origin: "Chicago, IL",
  destination: "Dallas, TX",
  departure_at: "2026-12-20T08:00",
  load_weight_lb: 36000,
  sample_interval_miles: 25,
};

const HEATMAP_REQUEST: HeatmapRequest = {
  load_weight_lb: 36000,
  departure_at: "2026-12-20T08:00:00-06:00",
  routes: [
    {
      id: "route-1",
      eta: "2026-12-20T23:00:00-06:00",
      geometry: { type: "LineString", coordinates: [] },
    },
  ],
};

function htmlErrorResponse() {
  const body = "<!DOCTYPE html><html><body>Bad Gateway</body></html>";
  return {
    ok: false,
    status: 502,
    json: async () => JSON.parse(body),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("API error parsing", () => {
  it("uses the plan fallback when the plan body is HTML", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => htmlErrorResponse()));

    await expect(requestPlan(PLAN_REQUEST)).rejects.toThrow(
      "Unable to plan this trip.",
    );
  });

  it("uses the heatmap fallback when the heatmap body is HTML", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => htmlErrorResponse()));

    await expect(requestHeatmap(HEATMAP_REQUEST)).rejects.toThrow(
      "Unable to load the corridor heatmap.",
    );
  });

  it("uses the search fallback when the places body is HTML", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => htmlErrorResponse()));

    await expect(searchPlaces("Chicago")).rejects.toThrow(
      "Unable to search places.",
    );
  });

  it("uses the reverse lookup fallback when the reverse body is HTML", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => htmlErrorResponse()));

    await expect(reversePlace(41.8781, -87.6298)).rejects.toThrow(
      "Unable to look up this location.",
    );
  });
});
