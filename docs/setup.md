# Local Setup

## Prerequisites

- Node.js 22+
- Docker (only for local PostgreSQL + Redis)
- Environment files: project root `.env` (OpenRouter settings) and `backend/.env` (see
  `backend/.env.example`)

## Start infrastructure

```bash
docker compose -f docker-compose.local.yml up -d
```

This starts PostgreSQL on `5432` and Redis on `6379` with local development credentials.
Without `REDIS_URL`, the backend falls back to in-memory shared state.

## Run the backend

```bash
cd backend
npm install
npm run dev
```

Useful checks:

```bash
npm run lint
npm run typecheck
npm run build
```

## Run the frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173/login`.

## Seeded demo users

| Role | Email | Password |
|---|---|---|
| FDE | `fde@demo.local` | `Fde@123` |
| SME | `sme@demo.local` | `Sme@123` |
| SME | `sme2@demo.local` | `Sme@123` |

Replace the demo accounts and secrets before any real deployment.

## Key environment variables

| Variable | Purpose |
|---|---|
| `JWT_SECRET` | 32+ character secret required when `NODE_ENV=production` |
| `DATABASE_URL` / `DATABASE_SSL` | PostgreSQL connection (TLS for Azure) |
| `REDIS_URL` | Optional shared Redis state |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | OpenRouter AI generation |
| `GEMINI_API_KEY` | Optional Gemini Live voice mode |
| `ADO_*` | Azure DevOps org/project/PAT |
| `MS_GRAPH_*`, `TEAMS_ORGANIZER_USER_ID` | Microsoft Graph / Teams insights |
