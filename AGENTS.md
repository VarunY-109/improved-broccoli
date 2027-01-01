# Coding Standards

Before writing code in either folder, set up and follow the official formatting,
linting, and style rules for the language/framework chosen for that folder.
Do not write code in a style the toolchain would reject.

## frontend/ — React (decided)

Stack: React + TypeScript + Vite + Material UI (`frontend/package.json`).
Design system: MUI theme in `frontend/src/theme.ts` — warm paper (`#f5f1e8`), deep pine primary (`#1d4a44`), clay secondary (`#bc6c25`); Fraunces serif headings + Public Sans body (loaded in `index.html`). Prefer MUI components (`Paper`, `TextField`, `RadioGroup`, `Chip`, `Alert`, icons from `@mui/icons-material`) over hand-rolled CSS; note installed MUI is v9 — `Stack` layout props (`alignItems`, `justifyContent`, `flexWrap`) go in `sx`, and `ListItemText` styling uses `slotProps`.

- Formatter: Prettier (`frontend/.prettierrc.json` — no semicolons, single quotes,
  2-space indent, trailing commas, 100-char width). Run `npm run format` before committing.
- Linter: oxlint with React/TypeScript plugins (`frontend/.oxlintrc.json`),
  including `react/rules-of-hooks` as error. Run `npm run lint`.
- TypeScript: `strict: true` plus `noUnusedLocals` / `noUnusedParameters`
  (`frontend/tsconfig.app.json`). Run `npm run typecheck` (or `npm run build`).
- Naming: PascalCase for components, camelCase for functions/variables/hooks
  (`useXyz`), kebab-case for non-component files unless the framework prescribes otherwise.
- Small single-purpose components/functions, typed props/interfaces, no `any` by default.
- No unused imports/variables; `npm run lint && npm run typecheck && npm run build` must pass.

Commands (in `frontend/`): `npm run dev`, `npm run format`, `npm run lint`, `npm run build`.

Docker (UI only): `frontend/Dockerfile` builds with Node 22 and serves `dist/` via nginx (`frontend/nginx.conf`).
Rebuild/run: `docker build -t project1-frontend:latest .` then
`docker run -d --name project1-frontend --restart unless-stopped -p 5173:80 project1-frontend:latest`
— app at http://localhost:5173/ (healthcheck: http://localhost:5173/healthz).

## AI layer — OpenRouter (decided)

- Model: `meta/muse-ember-1.1` via OpenRouter (`POST https://openrouter.ai/api/v1/chat/completions`).
- Config lives only in the project-root `.env` (gitignored): `OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`, `OPENROUTER_MODEL`. See `.env.example` for names/placeholders — never commit the real key.
- The key is server-side only: backend code reads it from `.env`; never expose it in the React frontend (no `VITE_*` key) or it will ship in the browser bundle.
- Note: this is a reasoning model — it can spend many tokens reasoning before answering, so allow a generous `max_tokens` (and optionally `reasoning: { effort: "low" }`) in AI calls.

## backend/ — Node.js + TypeScript (decided)

Stack: Express + TypeScript (strict) + PostgreSQL via `pg` (async repository in `backend/src/store.ts`) + Redis via `ioredis` for shared state (`backend/package.json`, `backend/src/`). Local dev: Postgres+Redis via `docker-compose.local.yml` (apps run on the host); production: 2 Azure Container Apps + Azure Database for PostgreSQL + Azure Cache — see `infra/azure-container-apps.md`. Legacy SQLite data was migrated with `backend/scripts/migrate-sqlite-to-postgres.ts` (better-sqlite3 is dev-only for that script).

- Formatter: Prettier (`backend/.prettierrc.json`, same style as frontend). Run `npm run format`.
- Linter: ESLint with typescript-eslint (`backend/eslint.config.mjs`). Run `npm run lint`.
- TypeScript: `strict`, `noUnusedLocals`/`noUnusedParameters` (`backend/tsconfig.json`). Run `npm run typecheck`.
- Structure: `src/server.ts` (entry) → `src/app.ts` (Express setup) → `src/routes/` (auth, assessments, ai),
  `src/auth.ts` (JWT + role guards), `src/store.ts` (Postgres repositories + seed),
  `src/db.ts` (pg pool + schema), `src/sharedState.ts` (Redis tickets/rate-limits/caches),
  `src/config.ts` (env: root `.env` shared secrets + `backend/.env`).
- Database: PostgreSQL (`DATABASE_URL`; local default matches `docker-compose.local.yml`, Azure Flexible Server in production with `DATABASE_SSL=true`). Schema is created idempotently at boot (`src/db.ts`); seeding runs under a Postgres advisory lock so concurrent replicas cannot double-seed. Shared state (voice tickets, login rate limit 10/15min, ADO design cache): Redis when `REDIS_URL` is set, bounded in-memory fallback for single-instance local dev (`src/sharedState.ts`).
- ADO integration (`backend/src/ado/`): Epic → Feature → User Story hierarchy, story design packet
  (fields, comments, attachments with extracted text). Real mode uses Azure DevOps REST APIs
  (`ADO_BASE_URL`/`ADO_ORGANIZATION`/`ADO_PROJECT`/`ADO_PAT` in `backend/.env`, PAT server-side only:
  WIQL + work items, comments (`7.1-preview.4`), attachment download). Without those env vars a synthetic
  demo provider (`demoData.ts`, with generated XLSX/PPTX/PDF/MD/CSV attachments) serves the same shapes.
  Extraction (`extractText.ts`): PDF (pdfjs), XLSX (ExcelJS), PPTX (slide XML), DOCX (mammoth),
  MD/TXT/CSV/JSON as text; per-file cap `ADO_ATTACHMENT_MAX_CHARS` (default 12000), prompt context cap 60000.
  Routes: `GET /api/ado/hierarchy`, `GET /api/ado/stories/:id/design`,
  `POST /api/ado/stories/:id/generate-questionnaire` (all FDE-only). Assessments can carry
  `adoStoryId/adoStoryTitle/adoSource` for traceability.
- Voice mode (SME only, optional): Gemini Live speech-to-speech via a backend WebSocket bridge
  (`backend/src/voice/geminiBridge.ts`, browser ↔ bridge ↔ Gemini; key in `backend/.env` only as
  `GEMINI_API_KEY`, model `GEMINI_LIVE_MODEL` default `gemini-3.8-live`). Session state and tools live in
  `backend/src/voice/sessionService.ts` (`get_current_question`, `search_question_context`,
  `record_answer` — confirmed answers only, server-validated — `complete_questionnaire`);
  sessions/transcripts/draft answers persist in the `voice_sessions` SQLite table (no raw audio stored).
  Endpoints: `POST /api/voice/sessions` (SME, mints a 60s one-time ticket), `GET /api/voice/sessions/:id`,
  `POST /api/voice/sessions/:id/end`; socket at `GET /api/voice/live?ticket=...` (upgrade).
  Frontend: `VoiceInterviewDialog` + AudioWorklet PCM16 capture (`public/audio-worklet/`). Without a key the
  API returns 503 and the typed form remains the fallback.
  Tables: users, assessments, questions, submissions, answers. Prepared statements only.
- Auth: bcrypt password hashes, JWT bearer tokens (8h), `requireRole('fde' | 'sme')` guards.
  Iteration-1 seeded demo users (replace before real use): `fde@demo.local` / `Fde@123` (FDE),
  `sme@demo.local` and `sme2@demo.local` / `Sme@123` (SME), plus one seeded published questionnaire.
- Validation with zod at every boundary; same generic login error for unknown email/wrong password.
  No secrets in code (environment variables only).
- Commands (in `backend/`): `npm run dev`, `npm run format`, `npm run lint`, `npm run typecheck`, `npm run build`.

Deployment (2 containers + managed services; details in `infra/azure-container-apps.md`):

- Backend container (`backend/Dockerfile`, `node dist/server.js`, non-root): env `NODE_ENV=production` (boot fails without a 32+ char `JWT_SECRET`), `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGIN=<ui origin>`. `GET /health` checks Postgres + Redis and 503s when either is down; SIGTERM drains HTTP/WebSockets before releasing pools.
- Frontend container (`frontend/Dockerfile`, nginx): `VITE_API_BASE_URL` is a **build-time** arg (backend FQDN) — app at the frontend ingress FQDN, `/healthz` for probes. Login portals: `/login` (choose FDE or SME) → `/fde` or `/sme` dashboards.
- Local: `docker compose -f docker-compose.local.yml up -d` for Postgres+Redis only, apps via `npm run dev` on the host.

## MCP server — Streamable HTTP (`/api/mcp`)

- Hosted inside the backend Express app (`backend/src/routes/mcp.ts`, `@modelcontextprotocol/sdk` stateless Streamable HTTP transport). Personal MCP keys are created/revoked in the UI "MCP keys" modal (`/api/mcp-keys`); keys are stored hashed (sha256), shown once, act as the owning user and respect existing RBAC/audience rules.
- Import Context (project creation/naming, ADO Epic/story import, Additional files) stays UI-only; MCP only reads project context via `list_projects`.
- MCP tools cover **Create** (`generate_questionnaire_draft`, `create_questionnaire`, `update_questionnaire`, rollback/checkpoint/project-move/archive tools, publish requires `confirmPublish: true`) and **Questionnaires** (`list_questionnaires`, `get_questionnaire`, `get_questionnaire_summary` with Signal Brief, `generate_ai_bias_insights`, `get_responses`, `get_history`). SME keys are role-scoped to read-only questionnaire tools.
- **Rule:** any future change to the Create section (fields, validation, audience rules, publish/review flow, rollback/checkpoints) must be implemented in BOTH the UI and the MCP tools.

## Both

- Indent/formatting as prescribed by each folder's formatter above.
- Descriptive names, concise comments only where intent is not obvious.
- Keep changes small and consistent with surrounding code.
