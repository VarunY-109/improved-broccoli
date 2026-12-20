# Architecture

## High-level design

```text
Browser (React + Vite)
   │  REST /api/* + WebSocket /api/voice/live
   ▼
Express backend (TypeScript, Node.js)
   ├── PostgreSQL (users, assessments, questions, submissions, answers, voice transcripts)
   ├── Redis (voice tickets, login rate limits, ADO design cache; in-memory fallback locally)
   ├── OpenRouter (questionnaire generation + context summarization)
   ├── Google Gemini Live (optional SME voice interviews)
   ├── Azure DevOps REST API (work-item hierarchy, comments, attachments)
   └── Microsoft Graph / Teams AI Insights (meeting notes + action items)
```

## Backend modules

| Module | Responsibility |
|---|---|
| `src/auth.ts` | JWT issuing/verification, `requireAuth`, role guards (`fde`, `sme`), bcrypt hashing |
| `src/store.ts` | PostgreSQL repositories, seeding, draft/submission/perspective queries |
| `src/db.ts` | Connection pool, idempotent schema creation, advisory-lock seeding |
| `src/sharedState.ts` | Redis-backed shared state with bounded in-memory fallback |
| `src/ado/` | Azure DevOps integration and demo-data provider; PDF/XLSX/PPTX/DOCX text extraction |
| `src/teams/` | Microsoft Graph app-only auth and Teams meeting insights |
| `src/voice/` | Gemini Live WebSocket bridge, session service, server-side tool calls |
| `src/routes/` | REST endpoints mounted under `/api/auth`, `/api/assessments`, `/api/ai`, `/api/ado`, `/api/teams`, `/api/voice` |

## Frontend

- React + TypeScript + Vite, Material UI theme with warm paper / deep pine / clay palette.
- Login portals choose FDE or SME; dashboards expose tabbed questionnaire, import, and summary views.
- Voice session page captures PCM16 audio and connects to the backend voice bridge.

## Data and security

- All external credentials are server-side environment variables (never shipped to the browser).
- JWT tokens are valid for 8 hours; login failures return a generic error message.
- Input is validated with Zod at route boundaries; SQL uses prepared statements.
- Voice sessions persist transcripts and confirmed answers, not raw audio.

## Deployment

- Local: PostgreSQL + Redis via `docker-compose.local.yml`, apps via `npm run dev`.
- Azure: two Container Apps (frontend nginx + backend) with Azure Database for PostgreSQL and
  Azure Cache for Redis. Details in `infra/azure-container-apps.md`.
