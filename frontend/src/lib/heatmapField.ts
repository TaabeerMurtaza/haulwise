/** Blend corridor samples into a continuous risk field for the map overlay. */

import { RISK_COLOR } from "./risk";
import type { HeatmapPoint, RiskClass, RouteResult } from "./types";

const RISK_SCORE: Record<RiskClass, number> = {
  low: 1,
  moderate: 2,
  high: 3,
  severe: 4,
  no_travel: 5,
};

const EARTH_RADIUS_MILES = 3958.7613;
const CORRIDOR_MILES = 25;
const GRID_SIZE = 200;

export function riskClassFromScore(score: number): RiskClass {
  if (score < 1.5) {
    return "low";
  }
  if (score < 2.5) {
    return "moderate";
  }
  if (score < 3.5) {
    return "high";
  }
  if (score < 4.5) {
    return "severe";
  }
  return "no_travel";
}

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

export function milesBetween(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(a));
}

export function interpolateRisk(
  lat: number,
  lon: number,
  points: HeatmapPoint[],
  hour: number,
): RiskClass {
  return riskClassFromScore(interpolateScore(lat, lon, points, hour));
}

function interpolateScore(
  lat: number,
  lon: number,
  points: HeatmapPoint[],
  hour: number,
): number {
  let weightSum = 0;
  let scoreSum = 0;

  for (const point of points) {
    const distance = milesBetween(lat, lon, point.lat, point.lon);
    if (distance < 0.05) {
      return RISK_SCORE[point.risk_by_hour[hour] ?? "low"];
    }
    const weight = 1 / distance ** 2;
    weightSum += weight;
    scoreSum += weight * RISK_SCORE[point.risk_by_hour[hour] ?? "low"];
  }

  return weightSum === 0 ? 1 : scoreSum / weightSum;
}

function distanceToSegment(
  lat: number,
  lon: number,
  start: number[],
  end: number[],
): number {
  const [startLon, startLat] = start;
  const [endLon, endLat] = end;
  const dx = endLon - startLon;
  const dy = endLat - startLat;
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((lon - startLon) * dx + (lat - startLat) * dy) / lengthSq),
        );
  return milesBetween(lat, lon, startLat + t * dy, startLon + t * dx);
}

function simplifyRoute(coordinates: number[][], maxPoints = 180): number[][] {
  if (coordinates.length <= maxPoints) {
    return coordinates;
  }
  const step = (coordinates.length - 1) / (maxPoints - 1);
  const simplified: number[][] = [];
  for (let index = 0; index < maxPoints; index += 1) {
    simplified.push(coordinates[Math.round(index * step)]);
  }
  return simplified;
}

function distanceToRoute(
  lat: number,
  lon: number,
  coordinates: number[][],
): number {
  const path = simplifyRoute(coordinates);
  let nearest = Number.POSITIVE_INFINITY;
  for (let index = 1; index < path.length; index += 1) {
    nearest = Math.min(
      nearest,
      distanceToSegment(lat, lon, path[index - 1], path[index]),
    );
  }
  return nearest;
}

function inCorridor(lat: number, lon: number, routes: RouteResult[]): boolean {
  return routes.some(
    (route) => distanceToRoute(lat, lon, route.geometry.coordinates) <= CORRIDOR_MILES,
  );
}

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

export interface HeatmapField {
  coordinates: [[number, number], [number, number], [number, number], [number, number]];
  riskByHour: Uint8Array[];
}

const RISK_INDEX: Record<RiskClass, number> = {
  low: 1,
  moderate: 2,
  high: 3,
  severe: 4,
  no_travel: 5,
};

const INDEX_RISK: RiskClass[] = [
  "low",
  "low",
  "moderate",
  "high",
  "severe",
  "no_travel",
];

export function corridorBounds(
  routes: RouteResult[],
): [[number, number], [number, number]] | null {
  const coordinates = routes.flatMap((route) => route.geometry.coordinates);
  if (coordinates.length === 0) {
    return null;
  }

  let minLon = coordinates[0][0];
  let minLat = coordinates[0][1];
  let maxLon = coordinates[0][0];
  let maxLat = coordinates[0][1];
  for (const [lon, lat] of coordinates) {
    minLon = Math.min(minLon, lon);
    minLat = Math.min(minLat, lat);
    maxLon = Math.max(maxLon, lon);
    maxLat = Math.max(maxLat, lat);
  }

  const pad = 0.4;
  return [
    [minLon - pad, minLat - pad],
    [maxLon + pad, maxLat + pad],
  ];
}

export function createHeatmapField(
  points: HeatmapPoint[],
  routes: RouteResult[],
): HeatmapField | null {
  const bounds = corridorBounds(routes);
  if (!bounds || points.length === 0) {
    return null;
  }

  const [[west, south], [east, north]] = bounds;
  const hourCount = points[0]?.risk_by_hour.length ?? 0;
  const corridor = new Uint8Array(GRID_SIZE * GRID_SIZE);
  const latitudes = new Float64Array(GRID_SIZE);
  const longitudes = new Float64Array(GRID_SIZE);

  for (let index = 0; index < GRID_SIZE; index += 1) {
    latitudes[index] = north - ((north - south) * index) / (GRID_SIZE - 1);
    longitudes[index] = west + ((east - west) * index) / (GRID_SIZE - 1);
  }

  for (let y = 0; y < GRID_SIZE; y += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      corridor[y * GRID_SIZE + x] = inCorridor(
        latitudes[y],
        longitudes[x],
        routes,
      )
        ? 1
        : 0;
    }
  }

  const riskByHour = Array.from({ length: hourCount }, (_, hour) => {
    const risks = new Uint8Array(GRID_SIZE * GRID_SIZE);
    for (let y = 0; y < GRID_SIZE; y += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        const cell = y * GRID_SIZE + x;
        if (!corridor[cell]) {
          continue;
        }
        risks[cell] =
          RISK_INDEX[interpolateRisk(latitudes[y], longitudes[x], points, hour)];
      }
    }
    return risks;
  });

  return {
    coordinates: [
      [west, north],
      [east, north],
      [east, south],
      [west, south],
    ],
    riskByHour,
  };
}

export function paintHeatmapImage(
  field: HeatmapField,
  hour: number,
): { url: string; coordinates: HeatmapField["coordinates"] } | null {
  const canvas = document.createElement("canvas");
  canvas.width = GRID_SIZE;
  canvas.height = GRID_SIZE;
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }

  const risks = field.riskByHour[hour] ?? field.riskByHour[0];
  if (!risks) {
    return null;
  }

  const image = context.createImageData(GRID_SIZE, GRID_SIZE);
  for (let cell = 0; cell < risks.length; cell += 1) {
    const riskIndex = risks[cell];
    const pixel = cell * 4;
    if (!riskIndex) {
      image.data[pixel + 3] = 0;
      continue;
    }
    const risk = INDEX_RISK[riskIndex] ?? "low";
    const [red, green, blue] = hexToRgb(RISK_COLOR[risk]);
    image.data[pixel] = red;
    image.data[pixel + 1] = green;
    image.data[pixel + 2] = blue;
    image.data[pixel + 3] = risk === "low" ? 110 : 175;
  }

  context.putImageData(image, 0, 0);
  return {
    url: canvas.toDataURL("image/png"),
    coordinates: field.coordinates,
  };
}

export function buildHeatmapImage(
  points: HeatmapPoint[],
  hour: number,
  routes: RouteResult[],
): { url: string; coordinates: HeatmapField["coordinates"] } | null {
  const field = createHeatmapField(points, routes);
  return field ? paintHeatmapImage(field, hour) : null;
}

export function nearestHeatmapPoint(
  lat: number,
  lon: number,
  points: HeatmapPoint[],
  maxMiles = 20,
): HeatmapPoint | null {
  let nearest: HeatmapPoint | null = null;
  let nearestMiles = maxMiles;
  for (const point of points) {
    const distance = milesBetween(lat, lon, point.lat, point.lon);
    if (distance <= nearestMiles) {
      nearest = point;
      nearestMiles = distance;
    }
  }
  return nearest;
}
