# Architecture

Haulwise is a React + Django application. The browser collects trip inputs and renders routes. The API owns geocoding, routing, weather sampling, risk scoring, and recommendation.

## Request flow

1. The driver picks origin and destination from place suggestions, or uses current location for the origin.
2. The driver submits departure time, load weight, and sample interval.
3. `POST /api/plan` uses the selected coordinates, or geocodes a typed place name, then requests three routes, samples checkpoints, fetches weather at each estimated arrival time, classifies risk, and ranks the routes. Departure must be within 14 days, and the trip must finish within 15 days. The weather request asks only for the forecast days needed to cover arrival, up to 15.
4. The UI draws the routes, checkpoints, and summaries.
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

Classification, aggregation, geometry, and interpolation are pure Python and do not import Django.

## Frontend

Single planner page:

- Trip form with place autocomplete and origin current location
- Map with three routes and risk-colored checkpoints
- Route cards and checkpoint list
- Corridor heatmap with a trip-window slider, hover weather, overlay toggle, and a truck marker that follows the selected route

The Mapbox public token is used only for map tiles. Routing and weather credentials stay on the server.

## Sampling

Checkpoints are placed at mile 0, every N miles, and at the destination. N is 10, 25, or 50. Arrival time uses Mapbox step durations when available, otherwise uniform speed from total duration and distance.

## Heatmap

The corridor is the union of the three routes buffered by 25 miles. Grid points are classified for each hour of the trip window, including one hour before departure and one hour after the latest arrival. If departure is less than one hour away, the window starts at the current hour. Load rules apply. The client stores the full hourly series, interpolates those samples into a continuous risk field, and updates the map from the slider index. The slider marks trip start and end. A truck marker follows the selected route for the chosen hour and faces the direction of travel. Hovering the corridor shows risk, wind, rain, and snow for the selected hour.
