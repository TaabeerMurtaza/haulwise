# Weather-Aware Truck Routing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a hosted React + Django app that returns three weather-scored truck routes and a 0–48 hour corridor heatmap.

**Architecture:** Django REST backend owns geocoding, routing, weather sampling, risk, and ranking. React frontend owns the form, Mapbox map, route cards, and heatmap slider. Pure Python modules implement risk and geometry so the 40% logic score is unit-tested without HTTP.

**Tech Stack:** Django 5, Django REST Framework, React 18, Vite, TypeScript, Mapbox GL JS / react-map-gl, Mapbox Geocoding + Directions, Open-Meteo Forecast.

**Spec:** `docs/specs/2026-12-19-weather-aware-truck-routing-design.md`  
**API:** `docs/api/plan-and-heatmap.md`

## Global Constraints

- Stack is React + Django, as required by the brief.
- Generate 3 route options via a third-party routing API; do not build a routing engine.
- Sample weather every 10, 25, or 50 miles at estimated arrival time.
- Apply the brief’s wind / rain / snow tables and load rules exactly.
- Recommend by fewest Severe miles, fewest High miles, lowest average risk, shortest travel time; rank No Travel miles before Severe (spec §6.5).
- Show routes, checkpoints, risk, ETAs, summaries on a map, plus a corridor heatmap with a 0–48 hour slider.
- Keep API secrets on the server. Mapbox public token may be used in the browser for tiles only.
- Prioritize correctness and clarity over extra features.
- Do not add auth, trip history, or live GPS.

---

## File map

| Path | Responsibility |
| --- | --- |
| `backend/config/` | Django settings, root URLs, CORS, env |
| `backend/apps/risk/classify.py` | Wind/rain/snow tables, load overrides, max hazard |
| `backend/apps/risk/aggregate.py` | Segment miles, average risk, route ranking |
| `backend/apps/routing/geometry.py` | Haversine, checkpoint sampling, corridor grid |
| `backend/apps/routing/geocode.py` | Mapbox geocoding |
| `backend/apps/routing/directions.py` | Mapbox directions + 3-route fallback |
| `backend/apps/weather/client.py` | Open-Meteo batch client |
| `backend/apps/weather/interpolate.py` | Weather at ETA |
| `backend/apps/routing/views.py` | `/api/plan`, `/api/heatmap`, `/api/health` |
| `backend/tests/` | Unit and API tests |
| `frontend/src/pages/PlannerPage.tsx` | Page composition |
| `frontend/src/components/TripForm.tsx` | Inputs |
| `frontend/src/components/RouteMap.tsx` | Map, polylines, checkpoints, heatmap layer |
| `frontend/src/components/RouteCards.tsx` | Summaries and recommendation |
| `frontend/src/components/CheckpointList.tsx` | Selected-route checkpoints |
| `frontend/src/components/HeatmapSlider.tsx` | 0–48 h control |
| `frontend/src/lib/api.ts` | Typed fetch helpers |
| `frontend/src/lib/risk.ts` | Risk colors and labels |

---

### Task 1: Scaffold Django and React projects

**Files:**
- Create: `backend/config/*`, `backend/manage.py`, `backend/requirements.txt`, `backend/.env.example`
- Create: `frontend/package.json`, `frontend/vite.config.ts`, `frontend/src/main.tsx`, `frontend/index.html`
- Modify: `backend/README.md`, `frontend/README.md`

**Interfaces:**
- Consumes: nothing
- Produces: Django on `:8000` with `GET /api/health` → `{ "ok": true }`; Vite React app on `:5173`

- [ ] **Step 1: Create Django project and apps**

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install django djangorestframework django-cors-headers requests python-dotenv
django-admin startproject config .
python manage.py startapp routing apps/routing
python manage.py startapp weather apps/weather
python manage.py startapp risk apps/risk
```

Register apps, DRF, CORS. Add `GET /api/health`.

- [ ] **Step 2: Create Vite React TypeScript app**

```bash
cd frontend
npm create vite@latest . -- --template react-ts
npm install
npm install mapbox-gl react-map-gl
```

- [ ] **Step 3: Verify both servers start**

Run: `python manage.py runserver` and `npm run dev`  
Expected: health endpoint returns ok; Vite serves the default page.

- [ ] **Step 4: Commit**

```bash
git add backend frontend
git commit -m "chore: scaffold Django API and React frontend"
```

---

### Task 2: Risk classification engine

**Files:**
- Create: `backend/apps/risk/classify.py`
- Test: `backend/tests/test_classify.py`

**Interfaces:**
- Consumes: nothing
- Produces:
  - `RiskClass = Literal["low","moderate","high","severe","no_travel"]`
  - `classify_wind(mph: float) -> RiskClass`
  - `classify_rain(in_hr: float) -> RiskClass`
  - `classify_snow(in_hr: float) -> RiskClass`
  - `apply_load_rules(wind_class: RiskClass, wind_mph: float, load_lb: float) -> RiskClass`
  - `checkpoint_risk(wind_mph: float, rain_in_hr: float, snow_in_hr: float, load_lb: float) -> RiskClass`

- [ ] **Step 1: Write failing boundary tests**

```python
from apps.risk.classify import classify_wind, classify_rain, classify_snow, apply_load_rules, checkpoint_risk

def test_wind_bands():
    assert classify_wind(24.9) == "low"
    assert classify_wind(25) == "moderate"
    assert classify_wind(35) == "high"
    assert classify_wind(45) == "severe"
    assert classify_wind(55) == "no_travel"

def test_rain_one_inch_is_severe_not_no_travel():
    assert classify_rain(1.00) == "severe"
    assert classify_rain(1.01) == "no_travel"

def test_load_override_heavy_wind():
    assert apply_load_rules("severe", 50, 30000) == "severe"
    assert apply_load_rules("severe", 50, 30001) == "no_travel"

def test_load_override_high_wind():
    assert apply_load_rules("high", 40, 40000) == "high"
    assert apply_load_rules("high", 40, 40001) == "severe"

def test_checkpoint_takes_worst_hazard():
    assert checkpoint_risk(10, 0.3, 0.0, 20000) == "high"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && pytest tests/test_classify.py -v`  
Expected: FAIL with import / not defined errors

- [ ] **Step 3: Implement classify.py using spec §6 bounds**

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && pytest tests/test_classify.py -v`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/apps/risk/classify.py backend/tests/test_classify.py
git commit -m "feat: classify checkpoint weather risk with load rules"
```

---

### Task 3: Route aggregation and recommendation

**Files:**
- Create: `backend/apps/risk/aggregate.py`
- Test: `backend/tests/test_aggregate.py`

**Interfaces:**
- Consumes: `RiskClass` from Task 2
- Produces:
  - `RISK_SCORE = {low:1, moderate:2, high:3, severe:4, no_travel:5}`
  - `segment_risk(a: RiskClass, b: RiskClass) -> RiskClass`
  - `summarize_route(checkpoints: list[Checkpoint], duration_seconds: int) -> RouteSummary`
  - `rank_routes(routes: list[RouteSummary]) -> list[RouteSummary]`

`Checkpoint` must include `mile: float` and `risk: RiskClass`.  
`RouteSummary` must include `no_travel_miles`, `severe_miles`, `high_miles`, `average_risk`, `duration_seconds`.

- [ ] **Step 1: Write failing ranking tests**

```python
def test_segment_uses_worse_endpoint():
    assert segment_risk("low", "severe") == "severe"

def test_rank_prefers_fewer_severe_miles_over_shorter_time():
    safer = summary(severe_miles=0, high_miles=10, average_risk=1.2, duration_seconds=20000)
    faster = summary(severe_miles=30, high_miles=0, average_risk=1.1, duration_seconds=10000)
    assert rank_routes([faster, safer])[0] is safer

def test_no_travel_ranks_before_severe():
    a = summary(no_travel_miles=0, severe_miles=50, duration_seconds=10000)
    b = summary(no_travel_miles=5, severe_miles=0, duration_seconds=9000)
    assert rank_routes([b, a])[0] is a
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && pytest tests/test_aggregate.py -v`  
Expected: FAIL

- [ ] **Step 3: Implement aggregate.py**

Attribute each consecutive checkpoint pair’s miles to `worse(a.risk, b.risk)`. Average risk is distance-weighted.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && pytest tests/test_aggregate.py -v`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/apps/risk/aggregate.py backend/tests/test_aggregate.py
git commit -m "feat: aggregate route risk miles and rank recommendations"
```

---

### Task 4: Geometry sampling and ETA

**Files:**
- Create: `backend/apps/routing/geometry.py`
- Test: `backend/tests/test_geometry.py`

**Interfaces:**
- Consumes: nothing
- Produces:
  - `haversine_miles(a: Coord, b: Coord) -> float`
  - `sample_checkpoints(coords: list[Coord], interval_miles: float) -> list[Sample]`
  - `elapsed_seconds_at_miles(samples, step_distances, step_durations, total_duration) -> list[float]`
  - `corridor_grid(routes: list[list[Coord]], buffer_miles=25, spacing_miles=15, cap=250) -> list[Coord]`

`Sample` includes `mile`, `lat`, `lon`. Always include origin and destination.

- [ ] **Step 1: Write failing sampling tests**

Use a synthetic east-west polyline of known length. Assert first mile is 0, last mile equals route length, interior miles are multiples of the interval, and a 50-mile interval on a 40-mile route still returns origin + destination.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && pytest tests/test_geometry.py -v`  
Expected: FAIL

- [ ] **Step 3: Implement geometry.py**

Walk cumulative haversine distance. Interpolate lat/lon on the segment that contains the target mile.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && pytest tests/test_geometry.py -v`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/apps/routing/geometry.py backend/tests/test_geometry.py
git commit -m "feat: sample route checkpoints and corridor grid"
```

---

### Task 5: Weather client and ETA interpolation

**Files:**
- Create: `backend/apps/weather/client.py`, `backend/apps/weather/interpolate.py`
- Test: `backend/tests/test_weather.py`

**Interfaces:**
- Consumes: checkpoint coordinates
- Produces:
  - `fetch_hourly(coords: list[Coord]) -> list[HourlySeries]`
  - `weather_at(series: HourlySeries, when: datetime) -> WeatherAtTime`

`WeatherAtTime` fields: `wind_mph`, `rain_in_hr`, `snow_in_hr`.  
Wind is `max(wind_speed_10m, wind_gusts_10m)`. Rain is `rain + showers`.

- [ ] **Step 1: Write interpolation tests with a fake hourly series**

Assert exact-hour lookup and midpoint interpolation. Mock HTTP; do not call Open-Meteo in unit tests.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && pytest tests/test_weather.py -v`  
Expected: FAIL

- [ ] **Step 3: Implement client + interpolate**

Request `wind_speed_unit=mph&precipitation_unit=inch&forecast_days=3`. Chunk or POST batches of ≤80 coordinates. Retry once on 429/5xx.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && pytest tests/test_weather.py -v`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/apps/weather backend/tests/test_weather.py
git commit -m "feat: fetch and interpolate hourly weather at checkpoint ETAs"
```

---

### Task 6: Geocoding, directions, and 3-route fallback

**Files:**
- Create: `backend/apps/routing/geocode.py`, `backend/apps/routing/directions.py`
- Test: `backend/tests/test_directions.py`

**Interfaces:**
- Consumes: Mapbox token from env
- Produces:
  - `geocode(query: str) -> Place`
  - `fetch_routes(origin: Place, dest: Place) -> list[RawRoute]`  # always tries to return 3

`RawRoute` includes `geometry`, `distance_miles`, `duration_seconds`, `steps`.

- [ ] **Step 1: Write mocked tests**

- Mapbox returns 3 alternatives → use them.  
- Mapbox returns 1 route → fallback requests via-points / motorway exclusion and still returns 3 distinct mocked geometries.  
- Duplicate geometries are dropped.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && pytest tests/test_directions.py -v`  
Expected: FAIL

- [ ] **Step 3: Implement geocode + directions per spec §8**

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && pytest tests/test_directions.py -v`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/apps/routing/geocode.py backend/apps/routing/directions.py backend/tests/test_directions.py
git commit -m "feat: geocode endpoints and return three distinct routes"
```

---

### Task 7: Plan and heatmap HTTP API

**Files:**
- Create: `backend/apps/routing/views.py`, `backend/apps/routing/urls.py`, serializers/validators
- Modify: `backend/config/urls.py`
- Test: `backend/tests/test_api.py`

**Interfaces:**
- Consumes: Tasks 2–6
- Produces: `POST /api/plan`, `POST /api/heatmap` matching `docs/api/plan-and-heatmap.md`

- [ ] **Step 1: Write API tests with mocked upstreams**

Cover 400 validation, happy-path plan with 3 routes and a recommended id, heatmap `risk_by_hour` length 49.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && pytest tests/test_api.py -v`  
Expected: FAIL

- [ ] **Step 3: Implement orchestration**

Plan flow: validate → geocode → routes → sample → weather at ETA → classify → aggregate → rank.  
Heatmap flow: corridor grid → hourly weather → classify each hour with load rules.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && pytest tests/test_api.py tests/test_classify.py tests/test_aggregate.py -v`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend
git commit -m "feat: expose plan and heatmap APIs"
```

---

### Task 8: React trip form and route cards

**Files:**
- Create: `frontend/src/pages/PlannerPage.tsx`, `frontend/src/components/TripForm.tsx`, `frontend/src/components/RouteCards.tsx`, `frontend/src/lib/api.ts`, `frontend/src/lib/risk.ts`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `POST /api/plan`
- Produces: submitted trip state and rendered route summaries

- [ ] **Step 1: Build the form**

Fields: origin, destination, departure datetime, load weight (lb), sample interval 10/25/50. Disable submit while loading. Show API errors.

- [ ] **Step 2: Render route cards from a fixture matching the API contract**

Show distance, duration, ETA, mile buckets, average risk, recommended badge.

- [ ] **Step 3: Wire live `/api/plan` against local Django**

Manual check: Chicago → Dallas returns three cards.

- [ ] **Step 4: Commit**

```bash
git add frontend
git commit -m "feat: add trip form and route summary cards"
```

---

### Task 9: Map, checkpoints, and route selection

**Files:**
- Create: `frontend/src/components/RouteMap.tsx`, `frontend/src/components/CheckpointList.tsx`
- Modify: `frontend/src/pages/PlannerPage.tsx`

**Interfaces:**
- Consumes: plan response routes + selected route id
- Produces: map with three polylines, risk-colored checkpoints, ETA popups

- [ ] **Step 1: Draw routes and fit bounds**

Recommended route uses a stronger stroke. Other routes stay visible but quieter.

- [ ] **Step 2: Add checkpoint markers and list**

Clicking a card selects that route. Checkpoint popup shows wind, rain, snow, arrival time, risk.

- [ ] **Step 3: Browser-verify selection and popups**

- [ ] **Step 4: Commit**

```bash
git add frontend
git commit -m "feat: show routes and weather checkpoints on the map"
```

---

### Task 10: Heatmap and 0–48 hour slider

**Files:**
- Create: `frontend/src/components/HeatmapSlider.tsx`
- Modify: `frontend/src/components/RouteMap.tsx`, `frontend/src/lib/api.ts`, `frontend/src/pages/PlannerPage.tsx`

**Interfaces:**
- Consumes: `POST /api/heatmap`
- Produces: corridor heatmap whose colors update from cached `risk_by_hour` as the slider moves

- [ ] **Step 1: Fetch heatmap after plan succeeds**

Do not block route display on heatmap.

- [ ] **Step 2: Render heatmap layer + slider**

Slider 0–48. Label the corresponding clock time. Changing the slider must not refetch.

- [ ] **Step 3: Browser-verify slider smoothness**

Drag the slider across several hours; map should update without flicker or remount.

- [ ] **Step 4: Commit**

```bash
git add frontend
git commit -m "feat: add corridor weather heatmap with 48-hour slider"
```

---

### Task 11: Hosting, README, and walkthrough notes

**Files:**
- Modify: `README.md`
- Create: `backend/.env.example`, deploy configs as needed
- Create: `docs/walkthrough.md` (Loom outline)

**Interfaces:**
- Consumes: working local app
- Produces: public frontend URL + public API URL

- [ ] **Step 1: Deploy backend and frontend**

Set `MAPBOX_ACCESS_TOKEN`, `DJANGO_SECRET_KEY`, `CORS_ALLOWED_ORIGINS`, `VITE_API_BASE_URL`, `VITE_MAPBOX_TOKEN`.

- [ ] **Step 2: Write README**

Setup, env vars, risk rules, sampling, ranking, known limits (Mapbox driving profile).

- [ ] **Step 3: Production smoke test**

Plan a real trip on the hosted URL. Confirm 3 routes, checkpoints, recommendation, heatmap slider.

- [ ] **Step 4: Commit**

```bash
git add README.md docs backend frontend
git commit -m "docs: add setup, deploy notes, and walkthrough outline"
```

---

## Spec coverage check

| Spec requirement | Task |
| --- | --- |
| Inputs: origin, destination, departure, load | 7, 8 |
| 3 route options | 6, 7 |
| Sample 10/25/50 at ETA | 4, 5, 7 |
| Risk tables + load rules | 2 |
| Recommendation ranking | 3, 7 |
| Map with routes, checkpoints, ETAs, summaries | 8, 9 |
| Corridor heatmap + 0–48 h slider | 10 |
| Hosted app + docs | 11 |
| Tests for boundaries and ranking | 2, 3, 7 |
