import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RouteResult } from "../lib/types";
import { RouteMap } from "./RouteMap";

const { fitBounds } = vi.hoisted(() => ({
  fitBounds: vi.fn(),
}));

vi.mock("react-map-gl/mapbox", async () => {
  const React = await import("react");

  const Map = React.forwardRef(function MockMap(
    props: {
      children?: React.ReactNode;
      onLoad?: () => void;
    },
    ref: React.ForwardedRef<{ fitBounds: typeof fitBounds }>,
  ) {
    React.useImperativeHandle(ref, () => ({ fitBounds }));
    React.useEffect(() => {
      props.onLoad?.();
    }, [props.onLoad]);
    return React.createElement("div", { "data-testid": "mapbox-map" }, props.children);
  });

  return {
    default: Map,
    Layer: () => null,
    Marker: ({ children }: { children?: React.ReactNode }) => children ?? null,
    Popup: ({ children }: { children?: React.ReactNode }) => children ?? null,
    Source: ({ children }: { children?: React.ReactNode }) => children ?? null,
  };
});

function routeWithBounds(
  id: string,
  coordinates: number[][],
): RouteResult {
  return {
    id,
    label: id,
    geometry: { type: "LineString", coordinates },
    distance_miles: 100,
    duration_seconds: 3600,
    eta: "2026-12-20T12:00:00-07:00",
    no_travel_miles: 0,
    severe_miles: 0,
    high_miles: 0,
    moderate_miles: 0,
    low_miles: 100,
    average_risk: 1,
    checkpoints: [],
  };
}

const COLORADO_ROUTES = [
  routeWithBounds("route-co", [
    [-104.82, 41.14],
    [-104.99, 39.74],
  ]),
];

const NORTHWEST_ROUTES = [
  routeWithBounds("route-nw", [
    [-122.33, 47.61],
    [-122.68, 45.52],
  ]),
];

beforeEach(() => {
  fitBounds.mockClear();
  vi.stubEnv("VITE_MAPBOX_TOKEN", "test-token");
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("RouteMap", () => {
  it("fits the camera to new route bounds after the map loads", () => {
    const { rerender } = render(
      <RouteMap
        routes={COLORADO_ROUTES}
        selectedRouteId="route-co"
        timeZone="America/Denver"
      />,
    );

    expect(fitBounds).toHaveBeenCalledWith(
      [
        [-104.99, 39.74],
        [-104.82, 41.14],
      ],
      {
        padding: { top: 120, bottom: 40, left: 40, right: 40 },
      },
    );

    fitBounds.mockClear();

    rerender(
      <RouteMap
        routes={NORTHWEST_ROUTES}
        selectedRouteId="route-nw"
        timeZone="America/Los_Angeles"
      />,
    );

    expect(fitBounds).toHaveBeenCalledWith(
      [
        [-122.68, 45.52],
        [-122.33, 47.61],
      ],
      {
        padding: { top: 120, bottom: 40, left: 40, right: 40 },
      },
    );
  });
});
