import { useState } from "react";
import { CheckpointList } from "../components/CheckpointList";
import { RouteCards } from "../components/RouteCards";
import { RouteMap } from "../components/RouteMap";
import { TripForm } from "../components/TripForm";
import { requestPlan } from "../lib/api";
import type { PlanRequest, PlanResponse } from "../lib/types";

export function PlannerPage() {
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(payload: PlanRequest) {
    setLoading(true);
    setError(null);
    try {
      const result = await requestPlan(payload);
      setPlan(result);
      setSelectedRouteId(result.recommended_route_id);
    } catch (caught) {
      setPlan(null);
      setSelectedRouteId(null);
      setError(caught instanceof Error ? caught.message : "Unable to plan this trip.");
    } finally {
      setLoading(false);
    }
  }

  const selectedRoute =
    plan?.routes.find((route) => route.id === selectedRouteId) ?? plan?.routes[0];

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
          />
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
