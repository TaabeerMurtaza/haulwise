/** Map of ranked routes, risk checkpoints, and the corridor heatmap overlay. */

import { useEffect, useMemo, useRef, useState } from "react";
import Map, {
  Layer,
  Marker,
  Popup,
  Source,
  type MapMouseEvent,
  type MapRef,
} from "react-map-gl/mapbox";
import type { FeatureCollection, LineString, Point } from "geojson";
import "mapbox-gl/dist/mapbox-gl.css";
import { formatDateTime } from "../lib/format";
import {
  createHeatmapField,
  nearestHeatmapPoint,
  paintHeatmapImage,
} from "../lib/heatmapField";
import { routeIdFromClick } from "../lib/mapClick";
import { RISK_COLOR, RISK_LABEL, ROUTE_COLOR } from "../lib/risk";
import { pointAlongRoute, tripProgress } from "../lib/tripClock";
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
  heatmapVisible?: boolean;
  departureAt?: string;
  hourAt?: string;
  onSelectRoute?: (routeId: string) => void;
}

interface PopupState {
  longitude: number;
  latitude: number;
  checkpoint?: Checkpoint;
  corridor?: {
    risk: RiskClass;
    wind_mph: number;
    rain_in_hr: number;
    snow_in_hr: number;
  };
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
  heatmapVisible = true,
  departureAt,
  hourAt,
  onSelectRoute,
}: RouteMapProps) {
  const token = import.meta.env.VITE_MAPBOX_TOKEN;
  const mapRef = useRef<MapRef>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [popup, setPopup] = useState<PopupState | null>(null);
  const [hoveringInteractive, setHoveringInteractive] = useState(false);
  const selectedRoute =
    routes.find((route) => route.id === selectedRouteId) ?? routes[0];
  const bounds = useMemo(() => routeBounds(routes), [routes]);

  useEffect(() => {
    if (!mapLoaded || !bounds) {
      return;
    }
    mapRef.current?.fitBounds(bounds, {
      padding: { top: 120, bottom: 40, left: 40, right: 40 },
    });
  }, [bounds, mapLoaded]);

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

  const heatmapField = useMemo(
    () => createHeatmapField(heatmapPoints, routes),
    [heatmapPoints, routes],
  );
  const heatmapImage = useMemo(
    () =>
      heatmapVisible && heatmapField
        ? paintHeatmapImage(heatmapField, heatmapHour)
        : null,
    [heatmapField, heatmapHour, heatmapVisible],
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

  const startPoint = selectedRoute?.geometry.coordinates[0];
  const endPoint =
    selectedRoute?.geometry.coordinates[
      selectedRoute.geometry.coordinates.length - 1
    ];
  const truck =
    selectedRoute && departureAt && hourAt
      ? pointAlongRoute(
          selectedRoute.geometry.coordinates,
          tripProgress(hourAt, departureAt, selectedRoute.eta),
        )
      : null;

  if (!token) {
    return (
      <section className="route-map missing-token" aria-label="Route map">
        <p>Map tiles are unavailable until a Mapbox token is configured.</p>
      </section>
    );
  }

  function handleMapClick(event: MapMouseEvent) {
    const checkpoint = event.features?.find(
      (feature) => feature.geometry.type === "Point",
    );
    if (checkpoint) {
      showCheckpoint(checkpoint);
      return;
    }
    const routeId = routeIdFromClick(event.features, selectedRouteId);
    if (routeId && routeId !== selectedRouteId) {
      onSelectRoute?.(routeId);
      setPopup(null);
    }
  }

  function handleMouseMove(event: MapMouseEvent) {
    setHoveringInteractive(
      Boolean(
        event.features?.some(
          (feature) =>
            feature.layer?.id === "checkpoint-circles" ||
            feature.layer?.id === "route-lines-hit",
        ),
      ),
    );
    showCorridorWeather(event);
  }

  function showCheckpoint(
    feature: NonNullable<MapMouseEvent["features"]>[number] | undefined,
  ) {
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

  function showCorridorWeather(event: MapMouseEvent) {
    if (!event.originalEvent.shiftKey) {
      return;
    }
    if (!heatmapVisible || heatmapPoints.length === 0) {
      return;
    }
    const point = nearestHeatmapPoint(
      event.lngLat.lat,
      event.lngLat.lng,
      heatmapPoints,
    );
    if (!point) {
      return;
    }
    setPopup({
      longitude: point.lon,
      latitude: point.lat,
      corridor: {
        risk: point.risk_by_hour[heatmapHour] ?? "low",
        wind_mph: point.wind_mph_by_hour[heatmapHour] ?? 0,
        rain_in_hr: point.rain_in_hr_by_hour[heatmapHour] ?? 0,
        snow_in_hr: point.snow_in_hr_by_hour[heatmapHour] ?? 0,
      },
    });
  }

  return (
    <section className="route-map" aria-label="Route map">
      <Map
        ref={mapRef}
        mapboxAccessToken={token}
        onLoad={() => setMapLoaded(true)}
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
        interactiveLayerIds={["checkpoint-circles", "route-lines-hit"]}
        onClick={handleMapClick}
        onMouseMove={handleMouseMove}
        cursor={hoveringInteractive || popup ? "pointer" : "grab"}
      >
        {heatmapImage ? (
          <Source
            id="heatmap"
            type="image"
            url={heatmapImage.url}
            coordinates={heatmapImage.coordinates}
          >
            <Layer
              id="heatmap-field"
              type="raster"
              paint={{
                "raster-opacity": 0.9,
                "raster-fade-duration": 0,
              }}
            />
          </Source>
        ) : null}
        <Source id="routes" type="geojson" data={routeCollection}>
          <Layer
            id="route-lines-hit"
            type="line"
            paint={{
              "line-width": 18,
              "line-opacity": 0,
            }}
          />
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
        {startPoint ? (
          <Marker longitude={startPoint[0]} latitude={startPoint[1]} anchor="bottom">
            <span className="route-endpoint start">Start</span>
          </Marker>
        ) : null}
        {endPoint ? (
          <Marker longitude={endPoint[0]} latitude={endPoint[1]} anchor="bottom">
            <span className="route-endpoint end">End</span>
          </Marker>
        ) : null}
        {truck ? (
          <Marker longitude={truck.lon} latitude={truck.lat} anchor="center">
            <span
              className="heading-marker"
              style={{ transform: `rotate(${truck.bearing}deg)` }}
              aria-label="Truck location"
            >
              <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
                <circle cx="24" cy="24" r="15" fill="#1a73e8" stroke="#ffffff" strokeWidth="3" />
                <path d="M24 11.5 33.5 32 24 27.2 14.5 32Z" fill="#ffffff" />
              </svg>
            </span>
          </Marker>
        ) : null}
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
              {popup.checkpoint ? (
                <>
                  <strong>Mile {popup.checkpoint.mile.toFixed(1)}</strong>
                  <p>{RISK_LABEL[popup.checkpoint.risk]}</p>
                  <p>{formatDateTime(popup.checkpoint.arrival_at, timeZone)}</p>
                  <p>{popup.checkpoint.wind_mph.toFixed(1)} mph wind</p>
                  <p>{popup.checkpoint.rain_in_hr.toFixed(2)} in/hr rain</p>
                  <p>{popup.checkpoint.snow_in_hr.toFixed(2)} in/hr snow</p>
                </>
              ) : popup.corridor ? (
                <>
                  <strong>Corridor weather</strong>
                  <p>{RISK_LABEL[popup.corridor.risk]}</p>
                  <p>{popup.corridor.wind_mph.toFixed(1)} mph wind</p>
                  <p>{popup.corridor.rain_in_hr.toFixed(2)} in/hr rain</p>
                  <p>{popup.corridor.snow_in_hr.toFixed(2)} in/hr snow</p>
                </>
              ) : null}
            </div>
          </Popup>
        ) : null}
      </Map>
    </section>
  );
}
