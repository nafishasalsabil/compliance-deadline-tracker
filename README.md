# Compliance Deadline Tracker

Track recurring compliance deadlines (templates → recurring instances), keep a history of submissions/verifications, and attach document metadata for evidence. This repository is an **MVP** intended for local development and iteration.

## Stack

- **Frontend**: React + TypeScript + Vite, Tailwind CSS (shadcn/ui-ready primitives)
- **Backend**: FastAPI, SQLAlchemy 2.x, Alembic
- **Database**: PostgreSQL
- **Auth + Storage**: Supabase (Auth JWT + Storage bucket uploads)

## Architecture summary

- **Service layer**: Business logic lives in `backend/app/services/*` (routes are thin).
- **Routes**: `backend/app/routes/*` aggregated under `/api` in `backend/app/main.py`.
- **Persistence**: SQLAlchemy models in `backend/app/models/*`, migrations in `backend/alembic/`.
- **Frontend API layer**: `frontend/src/services/*` (typed services built on a shared `apiFetch`).
- **Auth**:
  - Frontend: Supabase session + protected routes.
  - Backend: `Authorization: Bearer <jwt>` verified against **HS256 secret** or **JWKS** fallback.

## Core domain model

- **Compliance Item**
  - A reusable **template** for a recurring obligation (e.g. “Quarterly VAT filing”).
  - Belongs to a **Company**.
  - Has a recurrence definition: `frequency` plus schedule fields (day/month/custom interval).
  - When created, the backend generates the **first instance** if the schedule is valid.

- **Compliance Instance**
  - A single **occurrence** of an item with a concrete `due_date`.
  - Has a lifecycle `status` (`pending`, `in_progress`, `submitted`, `verified`, `overdue`).
  - **Effective overdue**: the API exposes `status="overdue"` when an instance is past due (before today, UTC) and still `pending`/`in_progress`.
  - When status becomes **submitted** or **verified**, the next instance may be generated automatically.

## Local setup (non-Docker)

### Prerequisites

- Python 3.10+
- Node.js 20+
- PostgreSQL 16 (or use Docker for DB)

### Backend

```bash
cd backend
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Backend runs at `http://localhost:8000` (API under `http://localhost:8000/api`).

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Frontend runs at `http://localhost:5173`.

## Environment variables

### Frontend (`frontend/.env`)

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_API_BASE_URL` (e.g. `http://localhost:8000`)
- `VITE_STORAGE_BUCKET` (default `documents`)

### Backend (`backend/.env`)

- `DATABASE_URL` (e.g. `postgresql+psycopg://postgres:postgres@localhost:5432/compliance`)
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` (used by the app for convenience in MVP)
- `SUPABASE_JWT_AUDIENCE` (default `authenticated`)
- **One of**:
  - `SUPABASE_JWT_SECRET` (HS256 verification), or
  - leave `SUPABASE_JWT_SECRET` empty to use JWKS (RS256) from `SUPABASE_URL`
- `FRONTEND_ORIGIN` (default `http://localhost:5173`)
- `CORS_ORIGINS` (optional CSV)

## Migrations (Alembic)

From `backend/`:

```bash
alembic upgrade head
```

After model changes:

```bash
alembic revision --autogenerate -m "describe change"
alembic upgrade head
```

## Docker (recommended for dev)

### Requirements

- Docker + Docker Compose

### Run everything

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
docker compose up --build
```

Apply migrations:

```bash
docker compose exec backend alembic upgrade head
```

The compose setup mounts source code for **hot reload**:
- Backend runs `uvicorn --reload`
- Frontend runs `vite --host 0.0.0.0`

## Seed data (local dev)

Seed is safe to run repeatedly (creates or reuses known records):

```bash
cd backend
python3 -m app.scripts.seed
```

Or with Docker:

```bash
docker compose exec backend python -m app.scripts.seed
```

It seeds:
- 2 users, 2 companies
- 5 compliance items (mixed frequencies)
- a set of generated instances
- a couple document metadata rows

## Demo (demo-ready SaaS flow)

### Run (Docker)

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
docker compose up --build
docker compose exec backend alembic upgrade head
```

### Create / mark a platform admin (local DB)

After you log in once (so the backend creates a `users` row for your Supabase user id), you can mark yourself as platform admin:

```bash
docker compose exec db psql -U postgres -d compliance -c "update users set is_platform_admin=true where email='YOUR_EMAIL_HERE';"
```

### Add demo data (one company)

While logged in, call the dev seed endpoint (uses your JWT; adds one company named **ABC Org** and demo templates/instances/docs/activity, and gives you an admin membership so you can see it):

```bash
curl -X POST http://localhost:8000/api/dev/seed-demo \
  -H "Authorization: Bearer YOUR_SUPABASE_JWT"
```

### Invite a company admin / member

- **Platform admin**: use `POST /api/admin/users` (platform-admin only) to provision users and optionally assign them to a company.
- **Company admin**: use the **Organization settings** page invite form to add members.

### Trigger deadline notifications (manual, dev)

```bash
curl -X POST http://localhost:8000/api/dev/run-notifications \
  -H "Authorization: Bearer YOUR_SUPABASE_JWT"
```

This returns:
- `instances_checked`
- `notifications_sent`
- `notifications_skipped`
- `notifications_failed`

## Future improvements

- **Memberships/roles**: real org membership model instead of MVP access rules.
- **Assigned user display**: resolve and display user details in instances list.
- **Calendar view**: month/week calendar for upcoming instances.
- **Notifications**: email/slack reminders and escalation rules.
- **Auditability**: richer activity log browsing + filtering.
- **Storage security**: signed URLs, scoped policies per company, virus scanning.
- **Background jobs**: periodic instance generation and overdue transitions.

