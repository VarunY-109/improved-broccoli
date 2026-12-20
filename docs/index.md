# ExpertSignal (Improved Broccoli)

ExpertSignal is a private expert interview workspace. It helps a Forward Deployed Engineer (FDE)
collect each Subject Matter Expert's (SME) view independently, then compare agreement and
disagreement by experience.

## What it does

- **FDE dashboard** — create questionnaires from scratch, from an Azure DevOps story, or from a
  Microsoft Teams meeting summary; publish assessments; compare SME perspectives.
- **SME dashboard** — answer published assessments with typed forms or the optional Gemini Live
  voice interview; save drafts before submitting.
- **AI assistance** — OpenRouter generates questionnaire drafts and summarizes ADO/Teams context
  server-side.
- **Voice mode** — browser ↔ backend WebSocket bridge ↔ Gemini Live, with server-validated tool
  calls that record only confirmed answers.

## Roles

| Role | Capabilities |
|---|---|
| **FDE** | Create/publish assessments, generate questionnaires with AI, pull ADO/Teams context, view summaries |
| **SME** | View published assessments, answer via form or voice, save drafts, submit responses |

## Service catalog metadata

- **Owner:** `user:default/varuny-109`
- **System:** `expertsignal`
- **Provided API:** `expertsignal-api` (OpenAPI 3.0) — see the API page in Backstage or
  `catalog/openapi.yaml`
- **Dependencies:** PostgreSQL, Redis, OpenRouter, Google Gemini Live, Azure DevOps,
  Microsoft Teams

## Repository layout

| Path | Purpose |
|---|---|
| `frontend/` | React + TypeScript + Vite + MUI UI |
| `backend/` | Express + TypeScript REST API and WebSocket voice bridge |
| `catalog/` | Backstage API/system/resource entities and OpenAPI spec |
| `docs/` | TechDocs source for this site |
| `infra/` | Azure Container Apps deployment notes |
| `docker-compose.local.yml` | Local PostgreSQL + Redis infrastructure |
