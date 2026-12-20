# Haulwise

Weather-aware truck routing. Haulwise helps a driver compare three routes using weather risk, load weight, and travel time, then recommends the safest option.

**Live app:** [https://haulwise-lake.vercel.app/](https://haulwise-lake.vercel.app/)

The app takes origin, destination, departure date/time, and load weight. Origin and destination use place autocomplete, and origin can use the current location. Origin and destination must be different places. Departure is read in the origin time zone, must be in the future, and can be up to 14 days ahead. The trip must finish within 15 days. Haulwise samples weather along each route at the truck’s estimated arrival time, scores checkpoints with wind, rain, snow, and load rules, and shows the result on a map with a fluid corridor heatmap for the trip window.

The first screen is prefilled with Chicago to Dallas, tomorrow at 08:00, and a 36,000 lb load so Compare routes works immediately.

## What a driver sees

- Three route options with distance, travel time, ETA, and risk-mile totals
- A recommended route chosen by fewest No Travel miles, then Severe, then High, then lowest average risk, then shortest time
- Checkpoints with ETA, wind, rain, snow, risk class, and the hazard that drove the class
- A corridor heatmap with a trip-window slider, start and end marks, and a heading arrow on the selected route
- Click a route on the map or its card to inspect it. Compare clears the previous trip and refits the map.

## Stack

- **Frontend:** React, TypeScript, Mapbox GL
- **Backend:** Django, Django REST Framework
- **Place search:** Photon
- **Routing / geocoding:** Mapbox
- **Weather:** Open-Meteo

## Repository layout

```
backend/     Django REST API
frontend/    React + TypeScript UI
docs/        Architecture, risk model, API contract, design notes
```

## Documentation

- [Architecture](docs/architecture.md)
- [Risk model](docs/risk-model.md)
- [Design notes](docs/design-notes.md)
- [API](docs/api.md)

## Local development

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py runserver 8080
```

The API uses port 8080 because port 8000 is commonly occupied by other local services.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Copy `backend/.env.example` to `backend/.env` and set `MAPBOX_ACCESS_TOKEN`. Copy `frontend/.env.example` to `frontend/.env` and set `VITE_MAPBOX_TOKEN` for map tiles. Place search uses Photon and does not require a key. Open-Meteo does not require a key for non-commercial use.

The Vite dev server proxies `/api` to `http://localhost:8080`.

## Tests

```bash
cd backend && pytest
cd frontend && npm test
```

GitHub Actions runs the same backend tests, frontend tests, and frontend production build on each push.

## License

MIT
