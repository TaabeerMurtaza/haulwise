/** Map a trip instant onto the heatmap hour list and the selected route. */

import { milesBetween } from "./heatmapField";

export interface RoutePoint {
  lon: number;
  lat: number;
  bearing: number;
}

export function hourIndexFor(hourLabels: string[], instant: string): number {
  if (hourLabels.length === 0) {
    return 0;
  }

  const target = new Date(instant).getTime();
  const first = new Date(hourLabels[0]).getTime();
  if (target <= first) {
    return 0;
  }

  const lastIndex = hourLabels.length - 1;
  const last = new Date(hourLabels[lastIndex]).getTime();
  if (target >= last) {
    return lastIndex;
  }

  for (let index = 1; index < hourLabels.length; index += 1) {
    const previous = new Date(hourLabels[index - 1]).getTime();
    const next = new Date(hourLabels[index]).getTime();
    if (target <= next) {
      const span = next - previous;
      return span === 0 ? index : index - 1 + (target - previous) / span;
    }
  }

  return lastIndex;
}

export function tripProgress(
  instant: string,
  departureAt: string,
  arrivalAt: string,
): number {
  const now = new Date(instant).getTime();
  const start = new Date(departureAt).getTime();
  const end = new Date(arrivalAt).getTime();
  if (end <= start) {
    return now >= end ? 1 : 0;
  }
  return Math.min(1, Math.max(0, (now - start) / (end - start)));
}

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

function toDegrees(value: number): number {
  return (value * 180) / Math.PI;
}

export function bearingDegrees(
  startLon: number,
  startLat: number,
  endLon: number,
  endLat: number,
): number {
  const y = Math.sin(toRadians(endLon - startLon)) * Math.cos(toRadians(endLat));
  const x =
    Math.cos(toRadians(startLat)) * Math.sin(toRadians(endLat)) -
    Math.sin(toRadians(startLat)) *
      Math.cos(toRadians(endLat)) *
      Math.cos(toRadians(endLon - startLon));
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

export function pointAlongRoute(
  coordinates: number[][],
  progress: number,
): RoutePoint {
  if (coordinates.length === 0) {
    return { lon: 0, lat: 0, bearing: 0 };
  }
  if (coordinates.length === 1) {
    return {
      lon: coordinates[0][0],
      lat: coordinates[0][1],
      bearing: 0,
    };
  }

  const clamped = Math.min(1, Math.max(0, progress));
  const lengths: number[] = [];
  let total = 0;
  for (let index = 1; index < coordinates.length; index += 1) {
    const [startLon, startLat] = coordinates[index - 1];
    const [endLon, endLat] = coordinates[index];
    const length = milesBetween(startLat, startLon, endLat, endLon);
    lengths.push(length);
    total += length;
  }

  if (total === 0) {
    const [lon, lat] = coordinates[0];
    const [endLon, endLat] = coordinates[coordinates.length - 1];
    return {
      lon,
      lat,
      bearing: bearingDegrees(lon, lat, endLon, endLat),
    };
  }

  let remaining = clamped * total;
  for (let index = 0; index < lengths.length; index += 1) {
    const length = lengths[index];
    const [startLon, startLat] = coordinates[index];
    const [endLon, endLat] = coordinates[index + 1];
    if (remaining > length && index < lengths.length - 1) {
      remaining -= length;
      continue;
    }
    const t = length === 0 ? 0 : remaining / length;
    return {
      lon: startLon + (endLon - startLon) * t,
      lat: startLat + (endLat - startLat) * t,
      bearing: bearingDegrees(startLon, startLat, endLon, endLat),
    };
  }

  const [lon, lat] = coordinates[coordinates.length - 1];
  const [prevLon, prevLat] = coordinates[coordinates.length - 2];
  return {
    lon,
    lat,
    bearing: bearingDegrees(prevLon, prevLat, lon, lat),
  };
}
