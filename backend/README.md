# Haulwise backend

Django REST API for Haulwise.

## Setup

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py runserver
```

## Tests

```bash
pytest
```

## Endpoints

- `GET /api/health` — service health
