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
