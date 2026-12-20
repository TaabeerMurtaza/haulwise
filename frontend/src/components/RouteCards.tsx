import { formatDateTime, formatDuration, formatMiles } from "../lib/format";
import type { RouteResult } from "../lib/types";

interface RouteCardsProps {
  routes: RouteResult[];
  recommendedRouteId: string;
  selectedRouteId: string;
  timeZone: string;
  onSelect: (routeId: string) => void;
}

export function RouteCards({
  routes,
  recommendedRouteId,
  selectedRouteId,
  timeZone,
  onSelect,
}: RouteCardsProps) {
  return (
    <section className="route-cards" aria-label="Route options">
      {routes.map((route) => {
        const recommended = route.id === recommendedRouteId;
        const selected = route.id === selectedRouteId;
        return (
          <article
            key={route.id}
            className={[
              "route-card",
              recommended ? "recommended" : "",
              selected ? "selected" : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <button
              type="button"
              className="route-card-select"
              aria-pressed={selected}
              aria-label={route.label}
              onClick={() => onSelect(route.id)}
            >
              <header>
                <h2>{route.label}</h2>
                {recommended ? <p className="badge">Recommended</p> : null}
              </header>
              <dl>
                <div>
                  <dt>Distance</dt>
                  <dd>{formatMiles(route.distance_miles)}</dd>
                </div>
                <div>
                  <dt>Travel time</dt>
                  <dd>{formatDuration(route.duration_seconds)}</dd>
                </div>
                <div>
                  <dt>ETA</dt>
                  <dd>{formatDateTime(route.eta, timeZone)}</dd>
                </div>
                <div>
                  <dt>Average risk</dt>
                  <dd>{route.average_risk.toFixed(2)}</dd>
                </div>
                <div>
                  <dt>No Travel</dt>
                  <dd>{formatMiles(route.no_travel_miles)}</dd>
                </div>
                <div>
                  <dt>Severe</dt>
                  <dd>{formatMiles(route.severe_miles)}</dd>
                </div>
                <div>
                  <dt>High</dt>
                  <dd>{formatMiles(route.high_miles)}</dd>
                </div>
                <div>
                  <dt>Moderate</dt>
                  <dd>{formatMiles(route.moderate_miles)}</dd>
                </div>
                <div>
                  <dt>Low</dt>
                  <dd>{formatMiles(route.low_miles)}</dd>
                </div>
              </dl>
            </button>
          </article>
        );
      })}
    </section>
  );
}
