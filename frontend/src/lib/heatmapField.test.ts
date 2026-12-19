import { describe, expect, it } from "vitest";
import {
  createHeatmapField,
  interpolateRisk,
  nearestHeatmapPoint,
  riskClassFromScore,
} from "./heatmapField";
import type { HeatmapPoint, RouteResult } from "./types";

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

  it("precomputes corridor risk for every hour so the slider can repaint", () => {
    const routes: RouteResult[] = [
      {
        id: "route-1",
        label: "Route A",
        geometry: {
          type: "LineString",
          coordinates: [
            [-87.63, 41.88],
            [-87.43, 41.88],
          ],
        },
        distance_miles: 10,
        duration_seconds: 600,
        eta: "2026-12-20T08:10:00-06:00",
        no_travel_miles: 0,
        severe_miles: 0,
        high_miles: 0,
        moderate_miles: 0,
        low_miles: 10,
        average_risk: 1,
        checkpoints: [],
      },
    ];
    const hourlyPoints: HeatmapPoint[] = [
      {
        ...POINTS[0],
        risk_by_hour: ["low", "severe"],
      },
      {
        ...POINTS[1],
        risk_by_hour: ["severe", "low"],
      },
    ];

    const field = createHeatmapField(hourlyPoints, routes);
    expect(field).not.toBeNull();
    const corridorCells = field!.riskByHour[0].filter((risk) => risk > 0);

    expect(corridorCells.length).toBeGreaterThan(0);
    expect(field!.riskByHour).toHaveLength(2);
    expect(field!.riskByHour[0]).not.toEqual(field!.riskByHour[1]);
  });
});
