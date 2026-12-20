/** Pick a route id from a Mapbox click, preferring an unselected overlap. */

interface ClickFeature {
  layer?: { id?: string };
  properties?: Record<string, unknown> | null;
}

const ROUTE_LAYERS = new Set(["route-lines", "route-lines-hit"]);

export function routeIdFromClick(
  features: ClickFeature[] | undefined,
  selectedRouteId?: string,
): string | null {
  const routeIds = (features ?? [])
    .filter((feature) => ROUTE_LAYERS.has(feature.layer?.id ?? ""))
    .map((feature) => feature.properties?.id)
    .filter((routeId): routeId is string => typeof routeId === "string");

  return (
    routeIds.find((routeId) => routeId !== selectedRouteId) ?? routeIds[0] ?? null
  );
}
