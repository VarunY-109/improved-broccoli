# REST API

ExpertSignal exposes a REST API at `http://localhost:4000` (local) with JWT bearer
authentication. The full OpenAPI 3.0 specification lives at
[`catalog/openapi.yaml`](https://github.com/VarunY-109/improved-broccoli/blob/main/catalog/openapi.yaml)
and is registered in Backstage as `api:default/expertsignal-api`.

## Endpoint groups

| Prefix | Purpose |
|---|---|
| `/api/auth` | Login, current user, logout |
| `/api/assessments` | Create/list/get assessments, submit responses, drafts, summaries |
| `/api/ai` | OpenRouter connectivity check and questionnaire generation |
| `/api/ado` | Azure DevOps hierarchy, story design packets, questionnaire generation |
| `/api/teams` | Teams meetings, AI insights, questionnaire generation |
| `/api/voice` | Create/end/list voice sessions and the live WebSocket bridge |

## Common status codes

- `200` / `201` — success
- `401` — missing/invalid or expired JWT
- `403` — role is not allowed to perform the action
- `404` — assessment or integration resource not found
- `429` — login rate limit exceeded
- `503` — optional capability unavailable (for example Gemini key not configured)
