# Haulwise backend

Django REST API for Haulwise.

## Setup

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py runserver 8080
```

The API uses port 8080 because port 8000 is commonly occupied by other local services.

## Tests

```bash
pytest
```

## Endpoints

- `GET /api/health` — service health
- `GET /api/places` — place autocomplete
- `GET /api/places/reverse` — label for a coordinate
- `POST /api/plan` — ranked routes, checkpoints, and recommendation
- `POST /api/heatmap` — corridor risk for hours 0 through 48
