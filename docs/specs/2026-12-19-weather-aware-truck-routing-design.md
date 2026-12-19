# Weather-Aware Truck Routing — Design Spec

**Date:** 2026-12-19  
**Status:** Planning (awaiting review before implementation)  
**Source:** `task/fs-assessment-spotter.pdf`

## 1. Goal

Build a hosted React + Django web app that takes origin, destination, departure date/time, and load weight, then returns three route options scored by weather risk at the truck’s estimated arrival time. The UI shows routes, checkpoints, risk, ETAs, and a corridor weather heatmap with a 0–48 hour forecast slider.

The brief says to prioritize correctness and clarity over extra features.

## 2. What the brief requires

### Inputs

- Origin and destination
- Departure date/time
- Load weight

### Behavior

- Generate **3 route options** using a routing API
- Sample weather every **10 / 25 / 50 miles**, using estimated arrival time at each checkpoint
- Classify weather risk with the provided wind / rain / snow tables and load rules
- Recommend the best route by: fewest Severe miles, fewest High miles, lowest average risk, shortest travel time
- Show all routes, checkpoints, risk levels, ETAs, and route summaries on a map
- Show a weather heatmap along the trip corridor with a 0–48 hour forecast slider

Third-party APIs for routing, geocoding, and weather are allowed. A custom routing engine is out of scope.

### Deliverables

- GitHub repository
- Hosted application
- 5–10 minute Loom walkthrough

### Evaluation

| Area | Weight |
| --- | --- |
| Routes, weather, risk, recommendation logic | 40% |
| UI, map, heatmap smoothness and performance | 40% |
| Code quality | 15% |
| Documentation and walkthrough | 5% |

## 3. Ambiguities and locked assumptions

These are explicit decisions so implementation does not guess later. Change them only if review says otherwise.

| Topic | Brief wording | Decision |
| --- | --- | --- |
| Sampling interval | “every 10 / 25 / 50 miles” | User-selectable: 10, 25, or 50 miles. Default **25**. |
| Combined hazards | Three separate tables | Checkpoint risk = **worst** of wind (after load rules), rain, and snow. |
| Wind measurement | “Wind” in mph | Use the **higher** of sustained wind and gusts when both exist. |
| Rain vs mixed precip | “Rain” | Use Open-Meteo `rain + showers` in in/hr. Snow uses `snowfall` in in/hr. |
| Load units | 30,000 lb / 40,000 lb | Input is pounds. |
| Boundary values | Tables use `<`, ranges, `≥`, `>` | Follow the tables exactly (see §6). Use a small epsilon only to absorb float noise, never to change a threshold. |
| Segment miles | “Severe miles”, “High miles” | Each polyline segment between consecutive checkpoints inherits the **worse** of the two endpoint risks. |
| Average risk | “Lowest average risk” | Distance-weighted mean of numeric scores: Low=1, Moderate=2, High=3, Severe=4, No Travel=5. |
| No Travel in ranking | Ranking omits No Travel | Rank **fewest No Travel miles first**, then the brief’s four keys. Still recommend the least-bad route and show a clear warning if every option has No Travel. |
| Fewer than 3 API routes | “Generate 3 route options” | If the routing API returns fewer than 3 distinct routes, synthesize additional candidates with via-waypoints and/or motorway exclusion, then keep the 3 most distinct. |
| Truck vs car routing | “truck driver” | Mapbox has no truck profile. Use Mapbox driving for geometry and duration. Apply load weight in the **risk engine**, which is what the brief specifies. Document this limitation. |
| Departure timezone | Unspecified | Interpret the entered local datetime in the **origin** timezone. |
| Heatmap window | “0–48 hour forecast slider” | Hours from **now** (request time), not from departure. Slider updates colors only; weather is fetched once. |
| Persistence | Not required | No user accounts, no saved trips. Optional in-memory/cache of weather responses is allowed. |

## 4. Architecture

Django owns all third-party calls, sampling, risk, and recommendation. React owns form state, map rendering, and the heatmap slider. API keys never ship to the browser except the Mapbox **public** token used for map tiles.

```
Browser (React)
  -> POST /api/geocode          optional typeahead
  -> POST /api/plan             routes + checkpoints + recommendation
  -> POST /api/heatmap          corridor grid, 0-48h risk per hour
Django
  -> Mapbox Geocoding
  -> Mapbox Directions (+ fallback candidate generation)
  -> Open-Meteo Forecast (batched coordinates)
  -> pure risk / sampling / ranking modules
```

Two endpoints keep the first paint fast: `/api/plan` returns as soon as the three routes are scored. `/api/heatmap` can load immediately after, using the corridor of those routes.

### Why this split

- Risk math is unit-testable without HTTP (40% of the grade).
- Heatmap payload is large; isolating it protects plan latency and slider smoothness (the other 40%).
- React never talks to Open-Meteo or Mapbox Directions directly, so keys and retry logic stay server-side.

## 5. External services

| Need | Service | Why |
| --- | --- | --- |
| Geocoding | Mapbox Geocoding | Same vendor as the map; good US address coverage. |
| Routing | Mapbox Directions `mapbox/driving` with `alternatives=true` | Reliably returns up to 3 routes (1 primary + 2 alternatives) with no 100 km cap. OpenRouteService alternatives fail above ~100 km, which is too short for truck trips. |
| Map tiles / GL | Mapbox GL JS via `react-map-gl` | Required map quality and heatmap layer support. |
| Weather | Open-Meteo Forecast API | No key for non-commercial use, hourly data, multi-location requests (up to 1000 points), `wind_speed_unit=mph`, `precipitation_unit=inch`. |

Open-Meteo hourly fields:

- `wind_speed_10m`, `wind_gusts_10m`
- `rain`, `showers`
- `snowfall`

Request `forecast_days=3` so a 48-hour slider plus a long trip still has coverage. Convert checkpoint ETA to UTC and pick the nearest hour; if the ETA sits between hours, linearly interpolate numeric weather values.

If Open-Meteo later requires a commercial key for a public demo, switch to their customer endpoint without changing the risk engine.

## 6. Risk rules (normative)

### 6.1 Base tables

**Wind (mph)**

| Low | Moderate | High | Severe | No Travel |
| --- | --- | --- | --- | --- |
| `< 25` | `25–34` | `35–44` | `45–54` | `≥ 55` |

Implementation bounds: `[0, 25)`, `[25, 35)`, `[35, 45)`, `[45, 55)`, `[55, ∞)`. The brief’s “25–34” / “35–44” / “45–54” are treated as contiguous integer bands; fractional mph uses the same cut points (34.9 is Moderate, 35.0 is High).

**Rain (in/hr)**

| Low | Moderate | High | Severe | No Travel |
| --- | --- | --- | --- | --- |
| `< 0.10` | `0.10–0.25` | `0.25–0.50` | `0.50–1.00` | `> 1.00` |

Bounds: `[0, 0.10)`, `[0.10, 0.25)`, `[0.25, 0.50)`, `[0.50, 1.00]`, `(1.00, ∞)`.  
Note: `1.00` is Severe; only values **greater than** 1.00 are No Travel.

**Snow (in/hr)**

| Low | Moderate | High | Severe | No Travel |
| --- | --- | --- | --- | --- |
| `< 0.5` | `0.5–1.0` | `1.0–2.0` | `2.0–3.0` | `> 3.0` |

Bounds: `[0, 0.5)`, `[0.5, 1.0)`, `[1.0, 2.0)`, `[2.0, 3.0]`, `(3.0, ∞)`.

### 6.2 Load overrides (wind only)

Applied **after** the base wind class:

1. Wind `≥ 55` mph → **No Travel** for any load (already in the table).
2. Wind `45–54` mph **and** load `> 30,000` lb → **No Travel**.
3. Wind `35–44` mph **and** load `> 40,000` lb → **Severe**.

Load does not change rain or snow classes. Equality at 30,000 or 40,000 does **not** trigger the override (`>` in the brief).

### 6.3 Checkpoint class

```
wind_class  = apply_load_rules(classify_wind(max(sustained, gust)), load_lb)
rain_class  = classify_rain(rain_in_hr + showers_in_hr)
snow_class  = classify_snow(snowfall_in_hr)
checkpoint  = max(wind_class, rain_class, snow_class)
```

Severity order: Low < Moderate < High < Severe < No Travel.

### 6.4 Route metrics

Checkpoints always include mile 0 (origin) and the destination, plus every N miles along the route.

For each consecutive pair `(A, B)`:

- `segment_miles = distance(B) - distance(A)`
- `segment_risk = worse(A.risk, B.risk)`
- add `segment_miles` to that risk’s mile bucket

Then:

- `no_travel_miles`, `severe_miles`, `high_miles`
- `average_risk = sum(segment_miles * score(segment_risk)) / total_miles`
- `duration_seconds` from the routing API
- `eta = departure_at + duration`

### 6.5 Recommendation order

Sort routes ascending by:

1. `no_travel_miles`
2. `severe_miles`
3. `high_miles`
4. `average_risk`
5. `duration_seconds`

The first route is recommended. Ties keep a stable order (original API order).

## 7. Sampling and ETA

1. Decode the route geometry to a polyline of `[lon, lat]` points.
2. Walk the polyline with haversine distance in miles.
3. Emit a checkpoint at 0, N, 2N, … and at the final mile marker.
4. Elapsed time at a checkpoint uses **step durations** from Mapbox when present, scaled onto cumulative distance. Fallback: uniform speed = total duration / total distance.
5. `arrival_at = departure_at + elapsed`.
6. Fetch weather for all checkpoint coordinates in batched Open-Meteo calls (chunk at 80 locations to stay under URL limits, or POST).

A 900-mile route at 10-mile sampling is ~91 checkpoints. Three routes ≈ 270 points, well within Open-Meteo batching.

## 8. Three-route generation

1. Geocode origin and destination to coordinates.
2. Request Mapbox Directions with `alternatives=true`, `geometries=geojson`, `overview=full`, `steps=true`.
3. Drop near-duplicates: two routes are duplicates if their lengths differ by `< 2%` **and** sampled Hausdorff-like overlap is high (share of points within 1 mile of the other route `> 0.9`).
4. If fewer than 3 remain, request extra candidates:
   - same O/D with `exclude=motorway`
   - left via-point and right via-point, offset perpendicular to the O/D great-circle by `min(80 miles, 20% of trip length)`
5. Score uniqueness again and keep 3 routes, preferring shorter duration among distinct candidates.
6. If the network still cannot produce 3 distinct roads (very short trips), return as many as exist and surface a UI notice. Do not invent fake geometry.

## 9. Heatmap

**Corridor:** union of the three route polylines, buffered by **25 miles**.

**Grid:** sample points every **15 miles** along each route, plus lateral offsets at ±15 and ±25 miles. Deduplicate points closer than 10 miles. Cap at **250** points; if over cap, increase spacing.

**Data:** one Open-Meteo batch for those points, hourly, hours 0–48 from now. For each point and hour, compute weather risk **without** trip ETA (the slider is a forecast clock). Load rules still apply, because the driver entered a load.

**Render:** Mapbox heatmap or circle layer. Slider changes the hour index in memory. No refetch on slide. Color scale matches the five risk classes.

**Performance targets:**

- Slider interaction stays visually continuous (no full map remount).
- Heatmap GeoJSON is built once per hour index from cached arrays.
- Plan response should feel usable before the heatmap arrives.

## 10. API contract (summary)

Full shapes live in `docs/api/plan-and-heatmap.md`.

### `POST /api/plan`

Request:

```json
{
  "origin": "Chicago, IL",
  "destination": "Dallas, TX",
  "departure_at": "2026-12-20T08:00:00",
  "load_weight_lb": 36000,
  "sample_interval_miles": 25
}
```

`origin` / `destination` may also be `{ "lat": ..., "lon": ..., "label": "..." }` after typeahead.

Response includes geocoded endpoints, three routes (geometry, distance, duration, ETA, mile buckets, average risk, checkpoints with weather + risk), `recommended_route_id`, and `warnings[]`.

### `POST /api/heatmap`

Request: route geometries from the plan response (or the same trip inputs).  
Response: `hours: 0..48`, `points: [{ lat, lon, risk_by_hour: RiskClass[] }]`.

### Errors

- 400 validation (missing fields, load ≤ 0, interval not in {10, 25, 50}, unparseable datetime)
- 404 geocode miss
- 422 no route found
- 502 upstream routing/weather failure, with a safe message

## 11. Frontend

Single-page layout:

- Left / top: trip form (origin, destination, datetime, load, sample interval)
- Main: Mapbox map with three colored polylines, recommended route emphasized, checkpoint markers colored by risk
- Side panel: route cards (distance, duration, ETA, mile buckets, average risk, recommended badge)
- Checkpoint list for the selected route
- Bottom: heatmap toggle + 0–48 h slider with the clock time labeled

Selecting a route highlights it and its checkpoints. Hovering a checkpoint shows wind, rain, snow, ETA, and class.

Empty, loading, and error states are required. No extra product features (auth, history, live GPS).

## 12. Backend modules

| Module | Responsibility |
| --- | --- |
| `apps.routing.geocode` | Mapbox geocode + reverse label |
| `apps.routing.directions` | Mapbox directions + 3-route fallback |
| `apps.routing.geometry` | Haversine, interpolate along polyline, corridor grid |
| `apps.weather.client` | Open-Meteo batch fetch + unit-normalized hourly series |
| `apps.weather.interpolate` | Value at ETA |
| `apps.risk.classify` | Tables + load rules + max hazard |
| `apps.risk.aggregate` | Segment miles, average risk, ranking |
| `apps.routing.views` | HTTP validation and orchestration |

Pure modules (`geometry`, `classify`, `aggregate`, `interpolate`) have no Django imports.

## 13. Testing

Minimum automated coverage before UI polish:

- Every risk table boundary (just below, at, just above)
- Load overrides at 30,000 / 30,001 / 40,000 / 40,001
- Combined hazard takes the max
- Sampling hits 0, N, destination on a known polyline
- Ranking order, including No Travel before Severe
- Directions fallback when Mapbox returns 1 route (mocked)
- `/api/plan` validation errors
- Heatmap hour arrays length 49 (0 through 48)

Manual checks: Chicago→Dallas, a short city pair, a departure 36 hours out, heavy load 45,000 lb.

## 14. Hosting and repo

- Monorepo: `frontend/` + `backend/`
- Frontend: Vercel (or equivalent static host)
- Backend: Render / Railway with `MAPBOX_ACCESS_TOKEN` and Django settings
- CORS limited to the frontend origin
- README: setup, env vars, how risk is computed, known limits (car routing profile, forecast uncertainty)
- Loom: input → 3 routes → checkpoint ETAs → recommendation why → heatmap slider

## 15. Out of scope

- Custom routing engine
- Live GPS tracking
- User accounts
- Turn-by-turn navigation
- Paid weather products unless Open-Meteo free tier is blocked
- Bridge-height / hazmat truck restrictions (documented limitation)

## 16. Build order

1. Risk engine + tests (locks the 40% logic)
2. Geometry sampling + ETA
3. Weather client
4. Routing + 3-route fallback
5. `/api/plan`
6. React form + route cards
7. Map + checkpoints
8. Heatmap + slider
9. Hosting, README, Loom

Do not start map polish before ranking tests pass.
