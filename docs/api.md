# API

Base URL (local): `http://localhost:8080`

Hosted app: [https://haulwise-lake.vercel.app/](https://haulwise-lake.vercel.app/)

All bodies are JSON. Times in responses are ISO-8601 with offset.

Risk class enum: `low` | `moderate` | `high` | `severe` | `no_travel`

## POST /api/plan

### Request

```json
{
  "origin": "Chicago, IL",
  "destination": "Dallas, TX",
  "departure_at": "2026-12-20T08:00:00",
  "load_weight_lb": 36000,
  "sample_interval_miles": 25
}
```

| Field | Rules |
| --- | --- |
| `origin`, `destination` | Non-empty string, or `{ "lat": number, "lon": number, "label"?: string }`. Origin and destination must be different places. Locations closer than 0.5 miles count as the same place. |
| `departure_at` | ISO local datetime without requiring offset; interpreted in origin timezone. Must be in the future and within 14 days from now. The trip must finish within 15 days from now. |
| `load_weight_lb` | Number `> 0` |
| `sample_interval_miles` | `10` \| `25` \| `50` |

### Response `200`

```json
{
  "origin": { "label": "Chicago, Illinois, United States", "lat": 41.8781, "lon": -87.6298, "timezone": "America/Chicago" },
  "destination": { "label": "Dallas, Texas, United States", "lat": 32.7767, "lon": -96.797, "timezone": "America/Chicago" },
  "departure_at": "2026-12-20T08:00:00-06:00",
  "load_weight_lb": 36000,
  "sample_interval_miles": 25,
  "recommended_route_id": "route-1",
  "warnings": [],
  "routes": [
    {
      "id": "route-1",
      "label": "Route A",
      "geometry": { "type": "LineString", "coordinates": [[-87.6298, 41.8781]] },
      "distance_miles": 925.4,
      "duration_seconds": 54120,
      "eta": "2026-12-20T23:02:00-06:00",
      "no_travel_miles": 0,
      "severe_miles": 12.5,
      "high_miles": 40.0,
      "moderate_miles": 180.2,
      "low_miles": 692.7,
      "average_risk": 1.42,
      "checkpoints": [
        {
          "mile": 0,
          "lat": 41.8781,
          "lon": -87.6298,
          "arrival_at": "2026-12-20T08:00:00-06:00",
          "wind_mph": 18.2,
          "rain_in_hr": 0.0,
          "snow_in_hr": 0.0,
          "risk": "low",
          "risk_drivers": ["wind"]
        }
      ]
    }
  ]
}
```

`routes` is ordered by recommendation rank (best first). `recommended_route_id` is `routes[0].id` unless a warning says otherwise.

When `sample_interval_miles` is `50`, `warnings` includes `50-mile sampling can miss short weather events. Use 10 or 25 miles for a closer check.`

### Errors

Error bodies are JSON: `{ "error": "...", "fields"?: { ... } }`. Expected failures return JSON, never Django HTML.

| Status | When |
| --- | --- |
| 400 | Validation failure `{ "error": "...", "fields": { ... } }`. A past departure returns `Departure must be in the future.` with field `departure_at`. Departure must also be within 14 days from now, and the trip must finish within 15 days from now. Same-city trips return `Origin and destination must be different places.` with field `destination`. Origin and destination closer than 0.5 miles count as the same place. |
| 404 | Origin or destination could not be geocoded. A weak or nonsense Mapbox match returns `No geocoding match for {query}`. |
| 422 | Routing API found no path |
| 502 | Mapbox geocode or directions failed, or Open-Meteo timezone or hourly lookup failed. Mapbox geocode and directions are single requests. A geocode transport or HTTP failure returns `{ "error": "Geocoding service failed" }`. A directions failure returns `{ "error": "Routing service failed" }`. Open-Meteo timezone lookup and hourly fetch retry on 429 or 5xx, then return `{ "error": "Weather service failed" }` if they still fail. |

## POST /api/heatmap

### Request

```json
{
  "load_weight_lb": 36000,
  "departure_at": "2026-12-20T08:00:00-06:00",
  "routes": [
    {
      "id": "route-1",
      "eta": "2026-12-20T23:00:00-06:00",
      "geometry": { "type": "LineString", "coordinates": [] }
    }
  ]
}
```

### Response `200`

```json
{
  "generated_at": "2026-12-19T15:00:00Z",
  "departure_at": "2026-12-20T14:00:00+00:00",
  "arrival_at": "2026-12-21T05:00:00+00:00",
  "hour_labels": ["2026-12-20T13:00:00Z", "2026-12-20T14:00:00Z"],
  "points": [
    {
      "lat": 41.88,
      "lon": -87.63,
      "risk_by_hour": ["low", "low", "moderate"],
      "wind_mph_by_hour": [18.2, 19.0, 22.4],
      "rain_in_hr_by_hour": [0.0, 0.0, 0.12],
      "snow_in_hr_by_hour": [0.0, 0.0, 0.0]
    }
  ]
}
```

Hours run from one hour before departure through one hour after the latest route arrival. If departure is less than one hour away, the first hour is the current hour. The client slider indexes these arrays. No extra weather fetch is required when the slider moves.

## GET /api/places

Query: `q` — place text. Queries shorter than 3 characters return `{ "results": [] }`.

```json
{
  "results": [
    { "label": "Chicago, Illinois, United States", "lat": 41.8756, "lon": -87.6244 }
  ]
}
```

## GET /api/places/reverse

Query: `lat`, `lon`.

```json
{ "label": "Chicago, Illinois, United States", "lat": 41.8781, "lon": -87.6298 }
```

## GET /api/health

`{ "ok": true }` for deploy checks.
