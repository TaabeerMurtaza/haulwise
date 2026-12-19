import { useMemo, useState } from "react";
import Map, {
  Layer,
  Popup,
  Source,
  type MapMouseEvent,
} from "react-map-gl/mapbox";
import type { FeatureCollection, LineString, Point } from "geojson";
import "mapbox-gl/dist/mapbox-gl.css";
import { formatDateTime } from "../lib/format";
import { RISK_COLOR, RISK_LABEL, ROUTE_COLOR } from "../lib/risk";
import type {
  Checkpoint,
  HeatmapPoint,
  RiskClass,
  RouteResult,
} from "../lib/types";

interface RouteMapProps {
  routes: RouteResult[];
  selectedRouteId: string;
  timeZone: string;
  heatmapPoints?: HeatmapPoint[];
  heatmapHour?: number;
}

interface PopupState {
  longitude: number;
  latitude: number;
  checkpoint: Checkpoint;
}

function routeBounds(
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

  return [
    [minLon, minLat],
    [maxLon, maxLat],
  ];
}

export function RouteMap({
  routes,
  selectedRouteId,
  timeZone,
  heatmapPoints = [],
  heatmapHour = 0,
}: RouteMapProps) {
  const token = import.meta.env.VITE_MAPBOX_TOKEN;
  const [popup, setPopup] = useState<PopupState | null>(null);
  const selectedRoute =
    routes.find((route) => route.id === selectedRouteId) ?? routes[0];
  const bounds = useMemo(() => routeBounds(routes), [routes]);

  const routeCollection = useMemo<FeatureCollection<LineString>>(
    () => ({
      type: "FeatureCollection",
      features: routes.map((route, index) => ({
        type: "Feature",
        properties: {
          id: route.id,
          color: ROUTE_COLOR[index % ROUTE_COLOR.length],
          selected: route.id === selectedRouteId,
        },
        geometry: route.geometry,
      })),
    }),
    [routes, selectedRouteId],
  );

  const heatmapCollection = useMemo<FeatureCollection<Point>>(
    () => ({
      type: "FeatureCollection",
      features: heatmapPoints.map((point) => {
        const risk = point.risk_by_hour[heatmapHour] ?? "low";
        return {
          type: "Feature",
          properties: {
            risk,
            color: RISK_COLOR[risk],
          },
          geometry: {
            type: "Point",
            coordinates: [point.lon, point.lat],
          },
        };
      }),
    }),
    [heatmapHour, heatmapPoints],
  );

  const checkpointCollection = useMemo<FeatureCollection<Point>>(
    () => ({
      type: "FeatureCollection",
      features: (selectedRoute?.checkpoints ?? []).map((checkpoint) => ({
        type: "Feature",
        properties: {
          mile: checkpoint.mile,
          risk: checkpoint.risk,
          color: RISK_COLOR[checkpoint.risk],
          arrival_at: checkpoint.arrival_at,
          wind_mph: checkpoint.wind_mph,
          rain_in_hr: checkpoint.rain_in_hr,
          snow_in_hr: checkpoint.snow_in_hr,
        },
        geometry: {
          type: "Point",
          coordinates: [checkpoint.lon, checkpoint.lat],
        },
      })),
    }),
    [selectedRoute],
  );

  if (!token) {
    return (
      <section className="route-map missing-token" aria-label="Route map">
        <p>Map tiles are unavailable until a Mapbox token is configured.</p>
      </section>
    );
  }

  function showCheckpoint(event: MapMouseEvent) {
    const feature = event.features?.[0];
    if (!feature || feature.geometry.type !== "Point") {
      return;
    }
    const [longitude, latitude] = feature.geometry.coordinates;
    const properties = feature.properties ?? {};
    setPopup({
      longitude,
      latitude,
      checkpoint: {
        mile: Number(properties.mile),
        lat: latitude,
        lon: longitude,
        arrival_at: String(properties.arrival_at),
        wind_mph: Number(properties.wind_mph),
        rain_in_hr: Number(properties.rain_in_hr),
        snow_in_hr: Number(properties.snow_in_hr),
        risk: properties.risk as RiskClass,
        risk_drivers: [],
      },
    });
  }

  return (
    <section className="route-map" aria-label="Route map">
      <Map
        mapboxAccessToken={token}
        initialViewState={
          bounds
            ? {
                bounds,
                fitBoundsOptions: {
                  padding: { top: 120, bottom: 40, left: 40, right: 40 },
                },
              }
            : { longitude: -96, latitude: 38, zoom: 3.5 }
        }
        style={{ width: "100%", height: "100%" }}
        mapStyle="mapbox://styles/mapbox/light-v11"
        interactiveLayerIds={["checkpoint-circles"]}
        onClick={showCheckpoint}
        onMouseMove={showCheckpoint}
        cursor={popup ? "pointer" : "grab"}
      >
        <Source id="heatmap" type="geojson" data={heatmapCollection}>
          <Layer
            id="heatmap-circles"
            type="circle"
            paint={{
              "circle-radius": 10,
              "circle-color": ["get", "color"],
              "circle-opacity": 0.35,
              "circle-blur": 0.4,
            }}
          />
        </Source>
        <Source id="routes" type="geojson" data={routeCollection}>
          <Layer
            id="route-lines"
            type="line"
            paint={{
              "line-color": ["get", "color"],
              "line-width": [
                "case",
                ["==", ["get", "selected"], true],
                6,
                3,
              ],
              "line-opacity": [
                "case",
                ["==", ["get", "selected"], true],
                0.95,
                0.45,
              ],
            }}
          />
        </Source>
        <Source id="checkpoints" type="geojson" data={checkpointCollection}>
          <Layer
            id="checkpoint-circles"
            type="circle"
            paint={{
              "circle-radius": 6,
              "circle-color": ["get", "color"],
              "circle-stroke-width": 1.5,
              "circle-stroke-color": "#ffffff",
            }}
          />
        </Source>
        {popup ? (
          <Popup
            longitude={popup.longitude}
            latitude={popup.latitude}
            anchor="bottom"
            closeOnClick={false}
            onClose={() => setPopup(null)}
          >
            <div className="checkpoint-popup">
              <strong>Mile {popup.checkpoint.mile.toFixed(1)}</strong>
              <p>{RISK_LABEL[popup.checkpoint.risk]}</p>
              <p>{formatDateTime(popup.checkpoint.arrival_at, timeZone)}</p>
              <p>{popup.checkpoint.wind_mph.toFixed(1)} mph wind</p>
              <p>{popup.checkpoint.rain_in_hr.toFixed(2)} in/hr rain</p>
              <p>{popup.checkpoint.snow_in_hr.toFixed(2)} in/hr snow</p>
            </div>
          </Popup>
        ) : null}
      </Map>
    </section>
  );
}
