# Haulwise

Weather-aware truck routing. Haulwise helps a driver compare three routes using weather risk, load weight, and travel time, then recommends the safest option.

The app takes origin, destination, departure date/time, and load weight. It samples weather along each route at the truck’s estimated arrival time, scores checkpoints with wind, rain, snow, and load rules, and shows the result on a map with a 0–48 hour corridor heatmap.

**Status:** planning complete, implementation not started.

## Stack

- **Frontend:** React, TypeScript, Mapbox GL
- **Backend:** Django, Django REST Framework
- **Routing / geocoding:** Mapbox
- **Weather:** Open-Meteo

## Repository layout

```
backend/     Django REST API (routing, weather, risk, recommendation)
frontend/    React + TypeScript UI (form, map, heatmap slider)
docs/        Design spec, implementation plan, API contract
```

## Docs

- [Design spec](docs/specs/2026-12-19-weather-aware-truck-routing-design.md)
- [Implementation plan](docs/plans/2026-12-19-weather-aware-truck-routing.md)
- [API contract](docs/api/plan-and-heatmap.md)

## What the driver sees

- Three route options on a map
- Checkpoints with ETA, weather, and risk level
- Route summaries: distance, duration, Severe/High miles, average risk
- A recommended route based on No Travel miles, Severe miles, High miles, average risk, then travel time
- A weather heatmap along the trip corridor with a 0–48 hour forecast slider

## Local development

Application scaffolding comes next. After that, local run will be:

```bash
# backend
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python manage.py runserver

# frontend
cd frontend
npm install
npm run dev
```

Environment variables will include a Mapbox token for the API and map tiles. Open-Meteo does not require a key for non-commercial use.

## License

MIT
