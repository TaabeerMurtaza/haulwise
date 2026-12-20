import { describe, expect, it } from "vitest";
import {
  hourIndexFor,
  pointAlongRoute,
  tripProgress,
} from "./tripClock";

const ROUTE = [
  [-87.63, 41.88],
  [-87.63, 40.88],
  [-87.63, 39.88],
];

describe("tripClock", () => {
  it("places departure and arrival on the slider without snapping to the nearest hour", () => {
    const labels = [
      "2026-12-22T13:00:00Z",
      "2026-12-22T14:00:00Z",
      "2026-12-22T15:00:00Z",
    ];

    expect(hourIndexFor(labels, "2026-12-22T08:00:00-06:00")).toBe(1);
    expect(hourIndexFor(labels, "2026-12-22T07:57:00-06:00")).toBeCloseTo(0.95);
  });

  it("keeps the truck at the origin before departure and at the destination after arrival", () => {
    expect(
      tripProgress(
        "2026-12-20T07:00:00-06:00",
        "2026-12-20T08:00:00-06:00",
        "2026-12-20T23:00:00-06:00",
      ),
    ).toBe(0);
    expect(
      tripProgress(
        "2026-12-21T00:00:00-06:00",
        "2026-12-20T08:00:00-06:00",
        "2026-12-20T23:00:00-06:00",
      ),
    ).toBe(1);
  });

  it("places the truck halfway along the selected route at mid-trip", () => {
    const progress = tripProgress(
      "2026-12-20T15:30:00-06:00",
      "2026-12-20T08:00:00-06:00",
      "2026-12-20T23:00:00-06:00",
    );
    const point = pointAlongRoute(ROUTE, progress);

    expect(progress).toBeCloseTo(0.5);
    expect(point.lat).toBeCloseTo(40.88, 1);
    expect(point.lon).toBeCloseTo(-87.63, 2);
    expect(point.bearing).toBeCloseTo(180, 0);
  });
});
