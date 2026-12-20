# Architecture

Haulwise is a React + Django application. The browser collects trip inputs and renders routes. The API owns geocoding, routing, weather sampling, risk scoring, and recommendation.

## Request flow

1. The driver picks origin and destination from place suggestions, or uses current location for the origin.
2. The driver submits departure time, load weight, and sample interval.
3. `POST /api/plan` uses the selected coordinates, or geocodes a typed place name, then requests three routes, samples checkpoints, fetches weather at each estimated arrival time, classifies risk, and ranks the routes. Departure must be in the future and within 14 days, and the trip must finish within 15 days. Origin and destination closer than 0.5 miles are rejected as the same place. A weak or nonsense Mapbox geocode is rejected. The weather request asks only for the forecast days needed to cover arrival, including the next hour when interpolation needs it, up to 16. The trip must still finish within 15 days.
4. The UI draws the routes, checkpoints, and summaries. Compare clears the previous trip, and the map refits to the new routes.
5. `POST /api/heatmap` builds a corridor grid and returns hourly risk from one hour before departure through one hour after the latest arrival. The slider reads cached values and does not refetch.

## Services

| Need | Service |
| --- | --- |
| Place search and reverse labels | Photon (OpenStreetMap) |
| Geocoding fallback, directions, map tiles | Mapbox |
| Hourly wind, rain, and snow | Open-Meteo |

Mapbox Directions is called with `alternatives=true`. If fewer than three distinct routes are returned, the API requests additional candidates with a motorway exclusion and perpendicular via-points, then keeps the three most distinct geometries.

Routing uses the Mapbox driving profile. Load weight is applied in the risk model. Bridge-height and hazmat restrictions are out of scope.

## Backend modules

| Module | Responsibility |
| --- | --- |
| `apps.routing` | Geocoding, directions, geometry, HTTP views |
| `apps.weather` | Open-Meteo client and ETA interpolation |
| `apps.risk` | Classification, load rules, aggregation, ranking |

Classification, aggregation, geometry, and interpolation are pure Python and do not import Django. Module notes at the top of those files describe the ranking, sampling, and interpolation rules.

Expected plan failures return JSON `{ "error": "...", "fields"?: { ... } }`, never Django HTML. A past departure returns 400 with `Departure must be in the future.` Same-city trips return 400 with `Origin and destination must be different places.` A weak geocode returns 404 with `No geocoding match for {query}`. A geocode transport or HTTP failure returns 502 with `Geocoding service failed`. Timezone or weather lookup failure returns 502 with `Weather service failed`.

## Frontend

Single planner page:

- Trip form with place autocomplete and origin current location
- Map with three routes and risk-colored checkpoints; click a route line to select it
- Route cards and checkpoint list
- Corridor heatmap with a trip-window slider, overlay toggle, and a heading arrow that follows the selected route

The Mapbox public token is used only for map tiles. Routing and weather credentials stay on the server.

Compare clears the previous trip results while the next plan loads. The map refits to the new routes. If an API response is HTML, the UI shows the existing fallback messages.

## Sampling

Checkpoints are placed at mile 0, every N miles, and at the destination. N is 10, 25, or 50. Arrival time uses Mapbox step durations when available, otherwise uniform speed from total duration and distance. A 50-mile interval adds the warning `50-mile sampling can miss short weather events. Use 10 or 25 miles for a closer check.`

## Heatmap

The corridor is the union of the three routes buffered by 25 miles. Grid points are classified for each hour of the trip window, including one hour before departure and one hour after the latest arrival. If departure is less than one hour away, the window starts at the current hour. Load rules apply. The client stores the full hourly series, interpolates those samples into a continuous risk field, and updates the map from the slider index. The slider marks trip start and end. A heading arrow follows the selected route for the chosen hour. Shift-hover on the corridor shows risk, wind, rain, and snow for the selected hour.
