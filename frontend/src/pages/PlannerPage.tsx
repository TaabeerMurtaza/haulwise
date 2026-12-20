/** Planner page: submit a trip, ignore stale responses, and render the result. */

import { useRef, useState } from "react";
import { CheckpointList } from "../components/CheckpointList";
import { HeatmapSlider } from "../components/HeatmapSlider";
import { RouteCards } from "../components/RouteCards";
import { RouteMap } from "../components/RouteMap";
import { TripForm } from "../components/TripForm";
import { requestHeatmap, requestPlan } from "../lib/api";
import { formatDateTime } from "../lib/format";
import { hourIndexFor } from "../lib/tripClock";
import type { HeatmapResponse, PlanRequest, PlanResponse } from "../lib/types";

export function PlannerPage() {
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [heatmap, setHeatmap] = useState<HeatmapResponse | null>(null);
  const [heatmapError, setHeatmapError] = useState<string | null>(null);
  const [heatmapHour, setHeatmapHour] = useState(0);
  const [heatmapLoading, setHeatmapLoading] = useState(false);
  const [heatmapVisible, setHeatmapVisible] = useState(true);
  const submitGeneration = useRef(0);

  async function handleSubmit(payload: PlanRequest) {
    const generation = ++submitGeneration.current;
    setLoading(true);
    setError(null);
    setPlan(null);
    setSelectedRouteId(null);
    setHeatmap(null);
    setHeatmapError(null);
    setHeatmapHour(0);
    setHeatmapLoading(true);
    setHeatmapVisible(true);
    try {
      const result = await requestPlan(payload);
      if (generation !== submitGeneration.current) {
        return;
      }
      setPlan(result);
      setSelectedRouteId(result.recommended_route_id);
      setLoading(false);
      try {
        const heatmapResult = await requestHeatmap({
          load_weight_lb: result.load_weight_lb,
          departure_at: result.departure_at,
          routes: result.routes.map((route) => ({
            id: route.id,
            eta: route.eta,
            geometry: route.geometry,
          })),
        });
        if (generation !== submitGeneration.current) {
          return;
        }
        setHeatmap(heatmapResult);
      } catch (caught) {
        if (generation !== submitGeneration.current) {
          return;
        }
        setHeatmapError(
          caught instanceof Error
            ? caught.message
            : "Unable to load the corridor heatmap.",
        );
      } finally {
        if (generation === submitGeneration.current) {
          setHeatmapLoading(false);
        }
      }
    } catch (caught) {
      if (generation !== submitGeneration.current) {
        return;
      }
      setPlan(null);
      setSelectedRouteId(null);
      setError(caught instanceof Error ? caught.message : "Unable to plan this trip.");
      setLoading(false);
      setHeatmapLoading(false);
    }
  }

  const selectedRoute =
    plan?.routes.find((route) => route.id === selectedRouteId) ?? plan?.routes[0];
  const hourLabel = heatmap?.hour_labels[heatmapHour]
    ? formatDateTime(heatmap.hour_labels[heatmapHour], plan?.destination.timezone)
    : "";

  return (
    <div className="app-shell">
      <header className="app-header">
        <p className="eyebrow">Weather-aware truck routing</p>
        <h1>Haulwise</h1>
        <p className="lede">
          Compare routes by weather risk, load weight, and travel time.
        </p>
      </header>

      <TripForm disabled={loading} onSubmit={handleSubmit} />

      {error ? (
        <p className="status error" role="alert">
          {error}
        </p>
      ) : null}

      {plan?.warnings.length ? (
        <ul className="warnings">
          {plan.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      ) : null}

      {plan && selectedRoute ? (
        <>
          <RouteMap
            routes={plan.routes}
            selectedRouteId={selectedRoute.id}
            timeZone={plan.destination.timezone}
            heatmapPoints={heatmap?.points}
            heatmapHour={heatmap ? heatmapHour : undefined}
            heatmapVisible={heatmapVisible}
            departureAt={plan.departure_at}
            hourAt={heatmap?.hour_labels[heatmapHour]}
            onSelectRoute={setSelectedRouteId}
          />
          {heatmapLoading ? (
            <p className="status">Loading corridor weather…</p>
          ) : null}
          {heatmap ? (
            <>
              <label className="heatmap-toggle">
                <input
                  type="checkbox"
                  checked={heatmapVisible}
                  onChange={(event) => setHeatmapVisible(event.target.checked)}
                />
                Show corridor weather
              </label>
              <HeatmapSlider
                hour={heatmapHour}
                hourCount={heatmap.hour_labels.length}
                hourLabel={hourLabel}
                startHour={hourIndexFor(heatmap.hour_labels, heatmap.departure_at)}
                endHour={hourIndexFor(heatmap.hour_labels, heatmap.arrival_at)}
                onChange={setHeatmapHour}
              />
            </>
          ) : null}
          {heatmapError ? (
            <p className="status error" role="alert">
              {heatmapError}
            </p>
          ) : null}
          <p className="ranking-note">
            The recommended route has the fewest No Travel miles, then the
            fewest Severe miles, then the fewest High miles, then the lowest
            average risk, then the shortest travel time.
          </p>
          <RouteCards
            routes={plan.routes}
            recommendedRouteId={plan.recommended_route_id}
            selectedRouteId={selectedRoute.id}
            timeZone={plan.destination.timezone}
            onSelect={setSelectedRouteId}
          />
          <CheckpointList
            routeLabel={selectedRoute.label}
            checkpoints={selectedRoute.checkpoints}
            timeZone={plan.destination.timezone}
          />
        </>
      ) : null}
    </div>
  );
}
