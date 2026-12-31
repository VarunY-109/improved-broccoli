# ExpertSignal (`improved-broccoli`) — Deep-dive project notes

> Companion exploration notes for `/home/varun_y/Documents/improved-broccoli/`.
> Naming archaeology: the **folder/GitHub repo** is `improved-broccoli`
> (`VarunY-109/improved-broccoli`), the **product** is **ExpertSignal**, the backend
> package is still called `project1-backend`, and the legacy SQLite file is
> `backend/data/project1.sqlite`. All four names refer to this one project.
>
> Explored: 2026-12-31 · Git state: branch `main`, HEAD `a7bd643`
> ("fix(import): MD upload silently dropped picker selections"), no tags, clean tree.
> Official docs live in `README`-style files: `AGENTS.md` (coding standards + decisions),
> `docs/*.md` (TechDocs site), `infra/azure-container-apps.md`. This file records what
> the *code* actually does, including where docs have drifted from code.

---

## 1. Executive summary

ExpertSignal is a **private expert-interview workspace**. A Forward Deployed Engineer
(**FDE**) creates a questionnaire, publishes it to selected Subject Matter Experts
(**SMEs**), and each SME answers **independently and privately** — via a typed form or an
optional AI voice interview. The FDE then compares agreement/disagreement across SME
segments (experience, AI-tool experience, domain, function, region), including anonymized
post-debate perspectives recorded during voice interviews.

Questionnaires contain two question types:

- **MCQ** — fixed options (validated ≥2; prompt asks for 3–5), answered with exact option text.
- **Statement** — rated 1 (strongly disagree) … 5 (strongly agree), with an optional
  free-text **rationale** ("why") per question.

Questionnaires are authored three ways: manually, from pasted context, from a **Markdown
file**, or **AI-generated** from (a) free-text context, (b) an **Azure DevOps** user-story
design packet (description, acceptance criteria, comments, extracted attachment text), or
(c) a **Microsoft Teams** meeting's facilitator AI summary + action items. AI generation is
server-side via OpenRouter and always produces an FDE-reviewable draft first.

Stack: React 19 + TypeScript + Vite + MUI 9 frontend · Express + TypeScript backend ·
PostgreSQL via `pg` · Redis (ioredis) for shared ephemeral state · OpenRouter for text AI ·
Gemini Live for voice · Azure DevOps REST + Microsoft Graph integrations · Azure Container
Apps deployment target (2 containers + managed Postgres/Redis).

Size (excluding `node_modules/`, `dist/`, lockfiles): ~21k lines in ~100 files.
Largest files: `frontend/src/pages/fde/ImportContextTab.tsx` (2,772),
`frontend/src/pages/VoiceSessionPage.tsx` (1,571), `backend/src/store.ts` (1,543),
`frontend/src/pages/SmeDashboard.tsx` (1,259), `frontend/src/pages/fde/QuestionnairesTab.tsx` (930).

## 2. Repository layout

| Path | Purpose |
|---|---|
| `frontend/` | React19 + TS + Vite 8 + MUI 9 SPA; nginx container for prod |
| `backend/` | Express + TS API (`src/server.ts` entry) + voice WebSocket bridge; Postgres repositories in `src/store.ts` |
| `backend/src/ado/` | Azure DevOps client + synthetic demo provider + attachment text extraction |
| `backend/src/teams/` | Microsoft Graph Teams-insights client + demo provider |
| `backend/src/voice/` | Gemini Live bridge + voice session/tool service |
| `backend/src/routes/` | `auth`, `assessments`, `projects`, `ai`, `ado`, `teams`, `voice` routers |
| `backend/scripts/migrate-sqlite-to-postgres.ts` | One-off, idempotent legacy SQLite → Postgres migration |
| `backend/data/` | Legacy SQLite files — **gitignored, local only** (`.gitignore` covers `data/`, `*.sqlite*`) |
| `catalog/` | Backstage entities (`entities.yaml`) + OpenAPI 3.0 (`openapi.yaml`) |
| `catalog-info.yaml` | Backstage Component for `improved-broccoli` (system `expertsignal`) |
| `docs/` + `mkdocs.yml` | TechDocs site: index / architecture / api / setup |
| `infra/azure-container-apps.md` | Azure deployment runbook (2 Container Apps + managed PG/Redis) |
| `docker-compose.local.yml` | **Infrastructure only** — Postgres 16 + Redis 7; apps run on host via npm |
| `AGENTS.md` | Binding coding standards + product decisions (see §13 for drift vs code) |

## 3. Architecture & topology

```text
Browser (React SPA)
   │  REST  /api/*  (JWT Bearer, 8h)          ┌─ OpenRouter (text AI, server-side key)
   │  WS    /api/voice/live?ticket=…          ├─ Google Gemini Live (voice, server-side key)
   ▼                                          ├─ Azure DevOps REST (Basic PAT) ── or demo provider
Express backend (Node 22, :4000)              ├─ Microsoft Graph (app-only OAuth2) ── or demo provider
   ├── PostgreSQL ─ users, projects/project_files, assessments, questions,
   │                submissions/answers/rationales, voice_sessions,
   │                assessment_drafts, voice_perspectives, epic_refresh_settings
   └── Redis ─ voice tickets (60s, one-time), login rate limits (10/15min),
               ADO story-design cache (600s)      [bounded in-memory fallback if no REDIS_URL]
```

Local dev: `docker compose -f docker-compose.local.yml up -d` (Postgres `:5432`, Redis
`:6379`, dev credentials in the compose file), then `npm run dev` in `backend/` (:4000)
and `frontend/` (:5173, no Vite proxy — frontend calls `VITE_API_BASE_URL`, default
`http://localhost:4000`).

Target Azure topology (documented, `infra/`): exactly **two containers** — frontend nginx
and backend Node — on Container Apps, backed by **Azure Database for PostgreSQL**
(`DATABASE_SSL=true`) and **Azure Cache for Redis** (`rediss://…:6380`, TLS). Backend
replicas are interchangeable: stateless JWT auth, tickets/caches in Redis, everything else
in Postgres. Frontend image bakes `VITE_API_BASE_URL` at build time, so the backend is
deployed first, its FQDN read back, then the frontend is built; `CORS_ORIGIN` is updated
to the frontend FQDN afterwards (documented chicken-and-egg sequence).

## 4. Frontend (`frontend/`)

**Entry** (`src/main.tsx`): `BrowserRouter → ThemeModeProvider → MotionConfig
(reducedMotion="user") → AuthProvider → App`. `index.html` loads Inter + JetBrains Mono
from Google Fonts and applies the saved/system theme (`expert-signal-theme` in
localStorage, `data-es-theme` attr) *before first paint* to avoid a flash.

**Routes** (`src/App.tsx`): `/` redirect by role (or `/login`), `/login`, `/fde`
(FDE only), `/sme` (SME only), `/sme/voice/:assessmentId` (SME only), `/profile`
(any role), `*` → `/`.

**Auth** (`context/AuthContext.tsx` + `lib/api.ts`): JWT stored in **localStorage**
(`expert-signal-token`), attached as `Authorization: Bearer …` by the single `request()`
wrapper; on load it calls `GET /api/auth/me` and clears the token on failure. Logout is
client-side only (clears storage; the JWT itself stays valid until expiry — see §10).
`VITE_API_BASE_URL` is build-time (`frontend/.env.example`); voice WS URL is derived by
rewriting `http→ws` (`voiceWebSocketUrl`, ticket + mode query params).

**Theme/design system** (`src/theme.ts`, 592 lines): MUI `createTheme` in light/dark
variants from one token set ("field notebook": warm paper page, deep-pine *spruce*
primary, *clay/brand* secondary, hairline borders, square-ish 4px radius), exposed to CSS
as `--es-*` variables (used by the small `index.css`: scrollbars, selection, reduced-motion).
Components overridden globally (CssBaseline, buttons, inputs, etc.). Shared UI primitives
live in `components/ui.tsx` (Panel, Metric, Stamp, EmptyState, LoadingSheet, …) plus
`AppHeader`, `SectionNavigator` (collapse state persisted in localStorage), `VoiceSignal`
(audio-reactive indicator), `Reveal` (framer-motion entrance), `ThemeModeToggle`,
`ProtectedRoute`.

**Pages**

- `LoginPage` — portal chooser (FDE vs SME) then email/password sign-in; role-aware
  redirect to `/fde` or `/sme`.
- `FdeDashboard` — loads assessments, users (audience previews), projects; hosts a
  `?tab=`-style section set: **Questionnaires** (`QuestionnairesTab`: list/filter/publish
  state, open summary), **Create** (`CreateQuestionnaireTab`: manual builder + AI draft
  from context, applies drafts into the editor, audience rules per assessment and per
  question via `AudiencePicker`), **Import context** (`ImportContextTab`, 2,772 lines —
  the biggest file: project rail (create/select projects, persist each project's ADO Epic
  number), source tabs for **ADO** (Epic lookup by ticket number → Feature/Story tree,
  story-design viewer with comments/attachments, per-FDE Epic auto-refresh setting),
  **Teams** (meeting list → insights viewer → generate), **Markdown files** (upload/persist
  per-project `.md` files via `/api/projects/:id/files`, generate from stored files)),
  and summary views.
- `SignalBrief` (`pages/fde/SignalBrief.tsx` + `lib/analysis.ts`) — client-side analysis
  over the summary payload: `deriveSignalBrief()` computes per-question verdicts
  (**aligned / leaning / fault-line**), segment gaps (experience, AI experience, domain,
  function, region), evidence/rationales; `buildBriefingMarkdown()` renders a copyable /
  downloadable Markdown brief (copy probe, copy all, export).
- `SmeDashboard` (1,259 lines) — published, audience-matching assessments only (server
  filters questions too); one-question-at-a-time typed flow with per-question rationale,
  progress, **same-day server draft autosave** (restore on reload; previous-day drafts are
  expired/discarded), Start-over (clears draft *and* voice progress), submit (one-shot,
  409 if already submitted), and entry into voice mode.
- `VoiceSessionPage` (1,571 lines) — ChatGPT-style session history (list/rename/delete/
  resume across assessments), live interview UI: mic capture via AudioWorklet
  (`public/audio-worklet/pcm16-processor.js` — 16 kHz PCM16, 100 ms chunks), playback of
  base64 audio from the bridge, typed-text mode as fallback, transcript rendering,
  progress, graceful stop/resume.
- `ProfilePage` — name/title + experience/AI-level + domain/function/region/site enums
  (shared constants mirror backend `profile.ts`); saving re-issues the JWT (backend
  returns a fresh token).

Audience-picker dimensions (both tiers): domains (10), function areas (11), regions (3),
sites (6), min years, AI levels (none/basic/regular/advanced).

## 5. Backend (`backend/`)

**Bootstrap** (`src/server.ts`): `initDatabase()` (schema) → `initSharedState()` (Redis
connect or warn + in-memory) → `seedDatabase()` (advisory-locked, see §7) → HTTP server +
voice WS attach → listen `:4000` (`PORT`). SIGTERM/SIGINT: stop WS, drain HTTP (25s
force-exit timer), then close Redis/Postgres pools — built for Container Apps rollouts.

**App** (`src/app.ts`): `trust proxy` = 1 (ACA ingress; makes `req.ip` the real client for
rate limiting), `helmet()`, CORS for `CORS_ORIGIN` + loopback :5173, JSON body parsing,
per-request pino logging (skips `/health`), deep health check `GET /health` (Postgres +
shared-state ping → 200/503), routers mounted at `/api/auth|assessments|projects|ai|ado|
teams|voice`, fallthrough 404, central error handler (Zod → 400 with `details.flatten()`,
`HttpError` → its status, else generic 500).

**Config** (`src/config.ts`): loads **two** env files — repo-root `.env` (shared:
OpenRouter key) then `backend/.env`. `JWT_SECRET` has a known dev fallback string, but
production (`NODE_ENV=production`) refuses to boot unless a ≥32-char secret is set.
Everything else defaults to local-dev values: Postgres URL, CORS origin, OpenRouter
(`meta/muse-ember-1.1`), Gemini Live model/voice, ADO/Graph blanks (= demo providers).

**Auth** (`src/auth.ts`): JWT HS256, 8h expiry, payload `{email, role}`, `sub` = user id.
`requireAuth` verifies **and re-loads the user from Postgres on every request** (deleted
users' tokens die immediately); `requireRole('fde'|'sme')` guards. Passwords are bcryptjs
(cost 10 at seed). Login: Zod-validated, rate-limited, **generic error** for unknown
email vs wrong password. Logout endpoint is stateless no-op `{ok:true}`.

**Shared state** (`src/sharedState.ts`): one facade, two implementations.
Redis mode: voice tickets `SETEX 60s` + `GETDEL` (one-time), login throttle
`INCR`+expire fixed window 10/15min keyed `ip:email`, story-design cache 600s.
In-memory fallback: equivalent Maps (design cache capped at 200 entries). ⚠️ If Redis is
configured but unreachable at boot it silently falls back to memory, and `pingSharedState()`
returns `true` when Redis isn't ready — so `/health` will *not* catch a replica that fell
back (replicas would then diverge on tickets/rate-limits).

### 5.1 Routes (actual code surface — 38 route registrations + health + WS upgrade)

| Prefix | Endpoints (auth) |
|---|---|
| `/api/auth` | `POST /login` (public, rate-limited), `GET /me`, `PUT /profile` (re-issues token), `GET /users` (FDE directory), `POST /logout` |
| `/api/assessments` | `GET /` (scoped list), `GET /:id` (visibility-filtered; hidden ⇒ 404), `POST /` (FDE create; project must be accessible), `POST /:id/submit` (SME; full validation), `GET|PUT|DELETE /:id/draft` (SME same-day draft), `GET /:id/summary` (FDE; segmented aggregates) |
| `/api/projects` | `GET /` (mine + same team), `POST /` (FDE), `PUT /:id/epic` (FDE; digits-only Epic number), `GET|POST /:id/files`, `DELETE /:id/files/:fileId` (FDE; MD context files ≤60k chars) |
| `/api/ai` | `POST /ping`, `POST /generate-questionnaire` (FDE), `POST /generate-from-markdown` (FDE; context truncated to 12k chars for generation) |
| `/api/ado` | all FDE: `GET /hierarchy`, `GET /epics/:id`, `GET|PUT|DELETE /epic-refresh`, `GET /stories/:id/design`, `POST /stories/:id/generate-questionnaire` |
| `/api/teams` | all FDE: `GET /meetings`, `GET /meetings/:id/insights`, `POST /meetings/:id/generate-questionnaire` (409 if no facilitator summary yet) |
| `/api/voice` | all SME: `POST /sessions` (create/resume + 60s ticket; 503 if no Gemini key, 409 if submitted), `GET /sessions`, `GET /sessions/:id`, `PATCH /sessions/:id` (rename), `DELETE /sessions/:id` (soft delete), `POST /sessions/:id/end` (**pauses**, resumable same-day) |
| WS | `GET /api/voice/live?ticket=…&mode=voice\|text` (upgrade; consumed ticket + session ownership checked) |

Router-level guards: `assessments`/`projects` use `requireAuth` then per-route roles;
`ado`/`teams` use `requireAuth + requireRole('fde')` for the whole router; `voice` the same
with `'sme'`; `ai` guards per-route.

### 5.2 Domain logic worth knowing

- **Audience targeting** (`src/profile.ts`): enums for domains/functions/regions/sites/AI
  levels. `matchesAudience`: AND across non-empty dimensions, OR within a dimension;
  `minYears` compares against profile years; empty rule = everyone. Applied at
  **assessment level and per-question level** (SMEs simply never receive non-matching
  questions — `visibleQuestionsForSme`).
- **FDE team sharing**: an FDE can access another FDE's assessments/projects iff both have
  the same **domain + function area** (`fdesShareTeam`). Invisible resources return 404, not 403.
- **Submission** (`POST /:id/submit`): every *visible* question must be answered; MCQ value
  must be an exact option; statement must be integer 1–5; rationales must reference known
  questions (trimmed, ≤1000 chars, empties dropped); duplicate submit ⇒ 409 (also a DB
  `UNIQUE(assessment_id, sme_id)` backstop). The stored submission **snapshots the SME's
  profile** (years/AI level from the body; domain/function/region/site from the user record)
  so later profile edits don't rewrite history.
- **Summary** (`GET /:id/summary`, FDE-only): per-question distributions (MCQ option counts;
  statement 1–5 histogram, average, "% agree" = scores ≥4), rationales, and segment
  breakdowns by experience bands (0–4 / 5–9 / 10+), AI level, domain, function, region;
  plus anonymized voice **perspectives** (counterpoint/summary/stance/conditions/values —
  SME and session ids stripped) and **voice evidence quotes**. Aggregation is in-memory over
  all submissions (fine at this scale).
- **Drafts**: typed drafts are day-scoped — a draft whose `dayKey` ≠ today (client-local
  `YYYY-MM-DD`) is discarded and progress cleared. Drafts are sanitized to visible question
  ids on read/write. Voice sessions follow the same same-day resume rule and can be seeded
  from a same-day typed draft (validated answers only), and voice progress syncs back into
  the typed draft as it goes — the two modes are interchangeable within a day.

### 5.3 AI generation (OpenRouter)

`src/ai.ts` is the only place the OpenRouter key is used (server-side; 60s timeout,
`reasoning: {effort: "low"}`, temperature 0.3 default). `generateQuestionnaireDraft(
title, context)` prompts for exactly 6 questions (3 MCQ + 3 statement, 5-minute, neutral,
surface disagreements) and demands JSON-only output; the reply is extracted
(first `{` … last `}`), Zod-validated (`draftSchema`: 4–10 questions, text ≥5 chars), and
MCQs re-checked for ≥2 options — invalid output ⇒ 502, never a half-broken draft.
`translateToEnglish()` normalizes each voice transcript fragment through the same model
(temperature 0; on any error the original text is kept). ADO/Teams context builders cap
the assembled prompt at 60,000 chars (description ≤8k, acceptance criteria ≤4k, each
comment ≤1.2k, attachments pre-truncated per-file); markdown generation truncates at 12k.

### 5.4 Azure DevOps integration (`src/ado/`)

Provider selection is automatic: **real mode** iff `ADO_ORGANIZATION + ADO_PROJECT +
ADO_PAT` are all set, else the **synthetic demo provider** (`demoData.ts`) serves identical
shapes, including generated XLSX/PPTX/PDF/MD/CSV attachment buffers (ExcelJS/JSZip/pdfkit).

Real mode (`client.ts`): Basic auth with PAT, 20s timeouts. Hierarchy via WIQL
(Epic/Feature/User Story in the project, **capped at 500 items**, batched `workitems?
$expand=relations`), tree rebuilt from `System.LinkTypes.Hierarchy-Reverse` relations,
sorted by type then id. Single-Epic lookup validates the item *is* an Epic and returns its
descendants. Story design packet: description + acceptance criteria (HTML → text),
comments via the preview comments API (7.1-preview.4, continuation-token paging, ≤10 pages
× 100), Epic/Feature titles by walking ≤2 parents, and **all attachments downloaded in
parallel and text-extracted** (`extractText.ts`: PDF via pdfjs page text, XLSX via ExcelJS
cell rendering, PPTX via slide-XML `<a:t>` extraction, DOCX via mammoth, MD/TXT/CSV/JSON as
text; per-file cap `ADO_ATTACHMENT_MAX_CHARS` default 12,000; unsupported/corrupt files
yield a per-attachment `note`, never a failed request).
**Epic auto-refresh**: a per-FDE setting (one Epic, interval 1–168h,
`epic_refresh_settings`) — the backend stores/touches `lastRefreshedAt` on live fetches;
there is **no backend scheduler** (refresh timing is a frontend concern).

### 5.5 Microsoft Teams integration (`src/teams/`)

Same demo-or-real pattern (`MS_GRAPH_TENANT_ID/CLIENT_ID/CLIENT_SECRET +
TEAMS_ORGANIZER_USER_ID`). App-only OAuth2 client-credentials against Microsoft Graph
(token cached with 60s skew buffer). Lists the organizer's recent (top 25) *online*
calendar meetings; resolves the online meeting by `JoinWebUrl`, then reads **only**
AI-generated facilitator notes + action items via
`GET /copilot/users/{organizer}/onlineMeetings/{id}/aiInsights` — never chat or documents.
Insights status is `available | pending | unknown` (they can take ~4h to appear);
generation returns 409 until available. Prerequisites (from `AGENTS.md`): scheduled
meeting, transcription/recording on, M365 Copilot licence for the organizer; channel
meetings unsupported by the API.

### 5.6 Voice mode (`src/voice/`, Gemini Live)

Architecture: **browser ↔ backend WS bridge ↔ Gemini Live** — the Gemini key never leaves
the backend, and *all* tool execution happens server-side against the DB, never trusting
the browser. Raw audio is never stored; transcripts + confirmed answers are.

- **Session lifecycle** (`routes/voice.ts`): SME-only. Create/resume returns a **60-second
  one-time ticket** (Redis `GETDEL` or memory equivalent). Same-day active/paused sessions
  resume; stale sessions from prior days are ended and a fresh one starts from the latest
  questions, seeded from any same-day typed draft. `…/end` *pauses* (resumable), it does
  not submit.
- **Bridge** (`geminiBridge.ts`): WS upgrade at `/api/voice/live` consumes the ticket,
  verifies session ownership + active/paused status, resumes the session, then speaks
  Gemini's Live WebSocket protocol directly: setup with `responseModalities: ["AUDIO"]`,
  configured voice (default `Kore`), input/output transcription, session resumption, and
  **9 function declarations**. PCM16 audio from the browser's AudioWorklet is forwarded;
  Gemini audio is streamed back; transcriptions are English-normalized via OpenRouter and
  appended to the stored transcript; tool calls are dispatched to the session service and
  results returned to the model. Silence/keepalive timers and interruption handling live here.
- **Session service/tools** (`sessionService.ts`, 776 lines): the model can call
  `get_current_question`, `get_interview_progress`, `get_recorded_answer`,
  `revise_answer`, `get_prior_perspective`, `search_question_context` (keyword-scored
  snippet search over questionnaire + ADO story corpus — description, criteria, comments,
  extracted attachments; top 3, ±200/500-char windows), `record_answer`,
  `record_perspective`, `complete_questionnaire`. **Mutating tools require
  `confirmed: true`** and are server-validated: answers are canonicalized (exact MCQ option
  text, or statement level words/numbers → 1–5), `record_answer` only accepts the *current*
  question, completion requires *all* questions answered and no existing submission
  (profile snapshot taken from the stored user at submit time).
- **Debate/perspectives**: when a just-recorded answer conflicts with anonymous prior views
  (other SMEs' submissions/perspectives), `record_answer` may return a `debate` opportunity;
  the interviewer may raise **one anonymized paraphrase** ("Another expert saw this
  differently" — never names/roles/tenure/counts/quotes), and only a *confirmed* SME stance
  is stored via `record_perspective` (stance `held|adjusted|conditional`, optional updated
  value, conditions) — capped at **3 debates per session**. Original answers are never
  auto-changed by debate; revisions need a separate confirmed `revise_answer`.
- **System prompt** (`buildVoiceSystemPrompt`): neutral interviewer, one question at a
  time, repeat-and-confirm before recording, ≤1 neutral probe for vague answers, ~5-minute
  target, explicit confirmation before submitting, polite stop without submitting.

## 6. Data model (PostgreSQL, created idempotently in `src/db.ts`)

No migration framework/version table — schema is `CREATE TABLE IF NOT EXISTS` +
`ADD COLUMN IF NOT EXISTS` backfills executed at boot (evolution is additive by hand).
Timestamps are **ISO-8601 TEXT** supplied by the app (legacy-SQLite compatibility), so
ordering relies on consistent ISO formatting. JSON payloads are stored as TEXT columns.

| Table | Contents |
|---|---|
| `users` | id, name, unique email, bcrypt hash, role `fde\|sme`, title, profile fields (years, AI level, domain, function, region, site) |
| `projects` | FDE-owned containers; optional `ado_epic_id`; creator FK |
| `project_files` | Markdown context files per project (filename, title, full content ≤60k), cascade delete |
| `assessments` | title/description, `draft\|published`, creator, optional project (+denormalized name), provenance: `ado_story_*`, `teams_meeting_*`, `md_*`; `audience_json` |
| `questions` | per-assessment order (`sort_order`), `mcq\|statement`, `options_json`, per-question `audience_json` |
| `submissions` | one per SME per assessment (UNIQUE), profile snapshot at submit time |
| `answers` / `rationales` | per-submission value JSON / free-text rationale, PK (submission, question) — note: `question_id` has **no FK** to `questions` |
| `assessment_drafts` | same-day typed draft (answers/rationales JSON, current index, day key), PK (assessment, SME) |
| `voice_sessions` | provider/model/status (`active\|paused\|completed\|ended\|error`), current question, draft answers/rationales/transcript JSON, day key, pause/delete soft-state timestamps |
| `voice_perspectives` | post-debate records (initial/post values, counterpoint, response summary, stance CHECK, conditions), UNIQUE (session, question) |
| `epic_refresh_settings` | one row per FDE: Epic id, interval 1–168h, last-refreshed |

Indexes on questions-order, submissions-by-assessment, answers/rationales by submission,
voice sessions by (assessment, status), perspectives by (assessment, question).
All access is via prepared/parameterized queries (`pool.query` with `$n` placeholders);
multi-row writes use the `withTransaction` helper in `db.ts`.

**Seeding** (`seedDatabase()` in `store.ts`): runs in a transaction under
`pg_advisory_xact_lock(987654321)` so concurrent replicas can't double-seed. If (and only
if) `users` is empty it inserts the demo accounts (1 FDE + 2 SMEs — emails/roles in code,
passwords documented in `docs/setup.md`; replace before real use), and if `assessments`
is empty it inserts one published demo questionnaire plus prior demo submissions, and
backfills profile taxonomy fields on demo accounts created before they existed.

## 7. Authorization/visibility matrix

| Resource | FDE | SME |
|---|---|---|
| Own assessments/projects (+ FDE teammates: same domain **and** function) | full CRUD + summary | — |
| Published assessments matching SME audience | — | read/submit (own questions only) |
| Draft / non-matching assessments | creator/team only | invisible (404) |
| Submissions | via summary only (aggregates, rationales, anonymized perspectives/evidence) | own only, exactly once |
| ADO / Teams / AI generation | ✔ (`requireRole('fde')` router-wide) | — |
| Voice sessions | — | own sessions only (`requireRole('sme')` + ownership 404s) |
| Project MD files / Epic link | creator/team FDEs | — |

## 8. Configuration

Two env files: repo-root `.env` (OpenRouter only) and `backend/.env` (everything else);
`frontend/.env` only carries the build-time `VITE_API_BASE_URL`. Real `.env` files are
gitignored; templates are `/.env.example`, `backend/.env.example`, `frontend/.env.example`.

| Group | Variables |
|---|---|
| Core | `PORT` (4000), `JWT_SECRET` (≥32 chars enforced in production), `CORS_ORIGIN`, `NODE_ENV` |
| Data | `DATABASE_URL`, `DATABASE_SSL` (true ⇒ TLS verify), `PGPOOL_MAX` (default 10), `REDIS_URL` (empty ⇒ in-memory shared state) |
| AI text | `OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`, `OPENROUTER_MODEL` (default `meta/muse-ember-1.1`) |
| Voice | `GEMINI_API_KEY` (empty ⇒ voice disabled, typed form fallback), `GEMINI_LIVE_MODEL` (`gemini-3.8-live`), `GEMINI_VOICE_NAME` (`Kore`) |
| ADO | `ADO_BASE_URL`, `ADO_ORGANIZATION`, `ADO_PROJECT`, `ADO_PAT`, `ADO_API_VERSION` (7.1), `ADO_ATTACHMENT_MAX_CHARS` (12000) |
| Teams/Graph | `MS_GRAPH_TENANT_ID`, `MS_GRAPH_CLIENT_ID`, `MS_GRAPH_CLIENT_SECRET`, `TEAMS_ORGANIZER_USER_ID` |

Local infra defaults (compose): Postgres user/db `expert_signal`, Redis no auth, both
host-published for dev. ⚠️ These are development credentials — production must override.

## 9. Deployment

- **Local**: compose brings up only Postgres+Redis; `npm run dev` for both apps
  (backend `tsx watch`, frontend Vite). Boot auto-creates schema + seeds.
- **Docker**: `backend/Dockerfile` (node:22, build → prune dev deps, non-root `node`
  user, `node dist/server.js`, :4000); `frontend/Dockerfile` (node:22-alpine build with
  `VITE_API_BASE_URL` build-arg → nginx:alpine, SPA fallback, `/healthz` probe).
- **Azure** (`infra/azure-container-apps.md`): 2 Container Apps (backend first so its FQDN
  can be baked into the frontend build; then set `CORS_ORIGIN` to the frontend FQDN),
  min-replicas 1 with HTTP-concurrency scaling (backend 1–10 @50, frontend 1–3 @100),
  secrets via Container Apps secret refs (Key Vault + managed identity is the documented
  hardening step), probes: backend `GET /health` (deep — DB **and** shared state),
  frontend `GET /healthz`. Voice pins one WebSocket per SME to a replica; tickets in
  Redis let the upgrade land anywhere. Legacy SQLite data moves with
  `backend/scripts/migrate-sqlite-to-postgres.ts` (idempotent `ON CONFLICT DO NOTHING`,
  preserves ids/timestamps; `better-sqlite3` is a devDependency for this script only).

## 10. Security model — strengths & gaps

**Strengths**

- All AI/integration keys server-side only (OpenRouter, Gemini, ADO PAT, Graph secret);
  the frontend bundle never contains them.
- Helmet headers, explicit-origin CORS, Zod validation at every route boundary,
  parameterized SQL everywhere, bcrypt hashing, generic login errors (no user enumeration),
  login rate limiting (10/15 min per IP+email), JWT re-validated against the DB per request.
- Production boot **fails fast** without a ≥32-char `JWT_SECRET`; Postgres TLS uses
  `rejectUnauthorized: true` when enabled.
- Voice: one-time 60s tickets, ownership checks, confirmed-only mutations, no raw audio
  stored, anonymous-only prior perspectives (ids stripped in summaries), SME-visible data
  minimized to their audience-filtered questions.

**Gaps / watch-outs**

- **JWT in localStorage** — readable by any XSS; and the logout endpoint doesn't revoke
  tokens (stateless 8h JWTs remain valid if copied). Consider httpOnly cookies/shorter
  access tokens + refresh rotation for real deployments.
- **Dev fallbacks**: known dev `JWT_SECRET` fallback when `NODE_ENV != production`;
  seeded demo accounts/questionnaire are created automatically on an empty DB — a
  production deploy on a fresh database starts with known credentials unless seeding is
  changed/removed.
- `trust proxy = 1` is correct behind ACA ingress but would let clients spoof `X-Forwarded-For`
  (rate-limit key) if the backend were ever exposed directly.
- Voice tickets travel in the WebSocket URL query string (observable in proxy/access logs).
- Uploaded project-file contents, transcripts, rationales and extracted attachment text are
  stored/held in plaintext (Postgres text columns; Redis story-design cache 600s) — treat
  the database/Redis as sensitive stores.
- Audience/team visibility is enforced in application code (store helpers + route checks),
  not DB policies — new endpoints must remember to use the visibility helpers.

## 11. Testing & verification

There are **no automated tests in the repo** (no `*.test.*`/`*.spec.*` files; no test
scripts in either `package.json`). Quality gates are lint + types + build, per `AGENTS.md`:

| Check | Result when explored (2026-12-31) |
|---|---|
| Backend `npm run lint` (ESLint typescript-eslint) | ✅ clean |
| Backend `npm run typecheck` (`tsc --noEmit`, strict + noUnused*) | ✅ clean |
| Backend `npm run build` | ✅ clean |
| Frontend `npm run lint` (oxlint) | ⚠️ passes with **9 warnings** (3× `only-export-components` in contexts/Reveal; 6× `set-state-in-effect` in dashboards/Import/Voice pages) |
| Frontend `npm run typecheck` (`tsc -b`, strict) | ✅ clean |
| Frontend `npm run build` | ✅ builds; single chunk **906 kB (276 kB gzip)** with Vite's >500 kB chunk-size warning (no code-splitting) |

Formatting: Prettier in both packages (no semicolons, single quotes, 2-space, trailing
commas, 100-char width) — `npm run format` before committing.

## 12. Documentation & catalog drift (docs vs code)

Worth fixing; none of these affect runtime behavior:

1. **OpenAPI (`catalog/openapi.yaml`) documents 29 operations; code exposes 38.**
   Missing: `PUT /api/auth/profile`, `GET /api/auth/users`,
   `POST /api/ai/generate-from-markdown`, and the entire `/api/projects` router
   (6 operations). `docs/api.md` likewise omits `/api/projects`.
2. **`docs/architecture.md` route table omits `/api/projects`** (mentions the table list
   users/assessments/questions/submissions/answers/voice — also missing projects,
   project_files, drafts, perspectives, epic_refresh_settings).
3. **`AGENTS.md` voice section lists 4 tools** (`get_current_question`,
   `search_question_context`, `record_answer`, `complete_questionnaire`); the bridge now
   declares **9** (adds progress, recorded-answer, revise, prior-perspective,
   record-perspective). Its "60s ticket / sessions persist in SQLite" phrasing also
   predates Postgres (voice sessions table) — the *behavior* described is otherwise right.
4. **`AGENTS.md` frontend design tokens are stale**: it cites Fraunces + Public Sans and
   older hex values; `index.html`/`theme.ts` now load **Inter + JetBrains Mono** with the
   spruce/brand "field notebook" token set (see git history: "Inter typography…",
   "field-notebook redesign").
5. `docs/setup.md` ports/accounts are accurate; `mkdocs.yml` TechDocs nav matches `docs/`.

## 13. Coding standards (from `AGENTS.md`, verified against tooling configs)

- **Frontend**: Prettier config as above; oxlint with React/TS plugins (`rules-of-hooks`
  as error); `strict` + `noUnusedLocals/Parameters`; PascalCase components, camelCase
  hooks/functions, kebab-case files; MUI components preferred over hand-rolled CSS
  (note MUI v9: layout props in `sx`, `ListItemText` via `slotProps`); no `any` by default.
  Gates: `npm run lint && npm run typecheck && npm run build` must pass.
- **Backend**: Prettier (same style) + ESLint typescript-eslint; strict TS; layered
  `server → app → routes/`, `auth.ts`, `store.ts`, `db.ts`, `sharedState.ts`, `config.ts`;
  Zod at boundaries; prepared statements only; secrets from env only.
- **Both**: descriptive names, concise comments where intent isn't obvious, small changes
  consistent with surrounding code; formatter/linter for the folder must accept the code.
- AI key hygiene is called out explicitly: OpenRouter key only in root `.env`, server-side
  only, never a `VITE_*` variable. Reasoning model ⇒ generous `max_tokens`, low effort.

## 14. Strengths, risks & technical debt

**Strengths**

- Clean provider abstraction for ADO/Teams (demo ⇄ real behind identical interfaces) —
  the whole product is demoable with zero Azure configuration.
- Thoughtful voice safety: confirmed-only recording/revision/submission, anonymity by
  construction, debate capped, same-day cross-mode (typed ⇄ voice) continuity.
- Stateless backend design (JWT + Postgres + Redis) makes Container Apps scaling trivial;
  graceful SIGTERM draining; advisory-lock seeding is replica-safe.
- Consistent validation (Zod), typed client/server contracts, role+audience visibility
  enforced centrally in store helpers.

**Risks / debt**

- **God files**: `ImportContextTab.tsx` (2,772), `VoiceSessionPage.tsx` (1,571),
  `store.ts` (1,543 — repositories + seeding + visibility + voice + drafts in one module).
- **No tests at all** — including no tests for summary aggregation, audience matching,
  SQL-free repositories, or the voice tool state machine (the riskiest logic).
- Frontend ships one 906 kB chunk (no route-level code-splitting); VoiceSessionPage and
  ImportContextTab dominate it.
- Schema evolution is hand-rolled `ADD COLUMN IF NOT EXISTS` at boot — no migration
  versions/rollback; JSON-in-TEXT columns and ISO-text timestamps trade type safety for
  legacy compatibility.
- Summary aggregation loads all submissions into memory per request (fine now, watch at scale).
- ADO hierarchy silently caps at 500 work items; comments at 1,000; Teams list at top 25.
- Epic "auto-refresh" is only a stored setting + timestamp touch — no backend scheduler;
  behavior depends on the frontend honoring it.
- Redis-unavailable-at-boot silently degrades to per-replica memory *and* reports healthy.

## 15. Suggested next steps (prioritized)

1. Add a minimal test suite around the riskiest pure logic: `matchesAudience`,
   summary aggregation, voice-tool canonicalization/confirmation rules, store visibility.
2. Refresh `openapi.yaml`/`docs/architecture.md`/`AGENTS.md` voice+theme sections
   (9 missing operations; 9 voice tools; Inter/JetBrains tokens).
3. Harden auth for real deployment: httpOnly cookie sessions (or short-lived access +
   refresh), revoke-on-logout, remove/rotate seeded demo accounts, keep the production
   JWT fail-fast.
4. Code-split heavy pages (Voice, Import) in Vite; split `store.ts` by aggregate and
   `ImportContextTab` by source (ADO/Teams/MD).
5. Decide Epic-refresh semantics: implement a backend scheduler or document it as
   frontend-driven; surface Redis-fallback state in `/health`.
6. Replace boot-time `ADD COLUMN` evolution with a real migration runner when the schema
   next changes materially.

## 16. Glossary

- **FDE** — Forward Deployed Engineer: creates/publishes questionnaires, imports context,
  reads summaries.
- **SME** — Subject Matter Expert: answers questionnaires (typed or voice).
- **Audience rule** — attribute targeting (domain/function/region/site/years/AI level);
  AND across dimensions, OR within. Empty = everyone.
- **Team (FDE)** — two FDEs sharing the same domain + function area can see each other's
  assessments/projects.
- **Story design packet** — ADO user story flattened for AI context: description,
  acceptance criteria, comments, extracted attachment text.
- **Signal Brief** — client-derived FDE analysis: per-question verdict
  (aligned/leaning/fault-line), segment gaps, evidence; exportable as Markdown.
- **Perspective / debate** — the voice interviewer's one anonymized contrasting-view
  discussion per contested question; the stored result is a *perspective* record.
- **`dayKey`** — the SME's local calendar day (`YYYY-MM-DD`) scoping draft/voice resume.
- **Provider (demo/real)** — ADO and Teams each swap between synthetic demo data and live
  APIs purely by env configuration; responses carry a `source` field.

## 17. Key file index

- Backend core: `src/{server,app,config,auth,db,store,sharedState,ai,profile,types,errors,logger}.ts`
- Backend routes: `src/routes/{auth,assessments,projects,ai,ado,teams,voice}.ts`
- Integrations: `src/ado/{client,demoData,extractText,types}.ts`,
  `src/teams/{client,demoData,types}.ts`, `src/voice/{geminiBridge,sessionService}.ts`
- Frontend core: `src/main.tsx`, `src/App.tsx`, `src/theme.ts`, `src/types.ts`,
  `lib/{api,analysis,day,profileOptions}.ts`, `context/{AuthContext,ThemeModeContext}.tsx`
- Frontend pages: `pages/{LoginPage,FdeDashboard,SmeDashboard,VoiceSessionPage,ProfilePage}.tsx`,
  `pages/fde/{CreateQuestionnaireTab,ImportContextTab,QuestionnairesTab,SignalBrief,AudiencePicker,types}.tsx/ts`
- Frontend components: `components/{AppHeader,SectionNavigator,ui,VoiceSignal,Reveal,
  ProtectedRoute,ThemeModeToggle}.tsx`; audio: `public/audio-worklet/pcm16-processor.js`
- Ops/docs: `docker-compose.local.yml`, `backend/Dockerfile`, `frontend/Dockerfile` +
  `nginx.conf`, `infra/azure-container-apps.md`, `catalog/{entities,openapi}.yaml`,
  `catalog-info.yaml`, `mkdocs.yml`, `docs/*.md`, `AGENTS.md`
- Tooling: `frontend/.prettierrc.json`, `frontend/.oxlintrc.json`,
  `backend/.prettierrc.json`, `backend/eslint.config.mjs`, both `tsconfig*.json`
