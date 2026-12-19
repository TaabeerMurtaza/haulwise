import { describe, expect, it } from "vitest";
import {
  interpolateRisk,
  nearestHeatmapPoint,
  riskClassFromScore,
} from "./heatmapField";
import type { HeatmapPoint } from "./types";

const POINTS: HeatmapPoint[] = [
  {
    lat: 41.88,
    lon: -87.63,
    risk_by_hour: ["low"],
    wind_mph_by_hour: [12],
    rain_in_hr_by_hour: [0],
    snow_in_hr_by_hour: [0],
  },
  {
    lat: 41.88,
    lon: -87.43,
    risk_by_hour: ["severe"],
    wind_mph_by_hour: [48],
    rain_in_hr_by_hour: [0],
    snow_in_hr_by_hour: [0],
  },
];

describe("heatmapField", () => {
  it("returns the nearer sample risk at a corridor point", () => {
    expect(interpolateRisk(41.88, -87.63, POINTS, 0)).toBe("low");
    expect(interpolateRisk(41.88, -87.43, POINTS, 0)).toBe("severe");
  });

  it("blends neighboring samples into a middle class", () => {
    expect(interpolateRisk(41.88, -87.53, POINTS, 0)).toBe("high");
  });

  it("maps a blended score onto the five risk classes", () => {
    expect(riskClassFromScore(1.2)).toBe("low");
    expect(riskClassFromScore(2.6)).toBe("high");
    expect(riskClassFromScore(4.8)).toBe("no_travel");
  });

  it("finds the nearest corridor sample for hover", () => {
    expect(nearestHeatmapPoint(41.88, -87.62, POINTS)?.lon).toBe(-87.63);
    expect(nearestHeatmapPoint(30, -100, POINTS)).toBeNull();
  });
});
