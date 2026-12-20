import dotenv from 'dotenv'
import path from 'node:path'

// Project-root .env holds shared secrets (OpenRouter key); backend/.env holds backend settings.
dotenv.config({ path: path.resolve(__dirname, '../../.env') })
dotenv.config({ path: path.resolve(__dirname, '../.env') })

// Fail fast in production: a missing/short secret would silently fall back to
// the well-known dev default below, letting anyone forge tokens in Azure.
const jwtSecret = process.env.JWT_SECRET ?? 'project1-dev-secret-change-me-in-production'
if (process.env.NODE_ENV === 'production') {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be set (32+ characters) when NODE_ENV=production')
  }
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret,
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  // Azure Database for PostgreSQL in production; local Postgres by default.
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgres://expert_signal:expert_signal_dev@localhost:5432/expert_signal',
  databaseSsl: process.env.DATABASE_SSL === 'true',
  // Optional: when set, shared state (voice tickets, rate limits, caches) lives
  // in Redis so replicas are interchangeable. Unset falls back to in-memory
  // state for single-instance local development.
  redisUrl: process.env.REDIS_URL ?? '',
  ado: {
    baseUrl: (process.env.ADO_BASE_URL ?? 'https://dev.azure.com').replace(/\/$/, ''),
    organization: process.env.ADO_ORGANIZATION ?? '',
    project: process.env.ADO_PROJECT ?? '',
    pat: process.env.ADO_PAT ?? '',
    apiVersion: process.env.ADO_API_VERSION ?? '7.1',
    attachmentMaxChars: Number(process.env.ADO_ATTACHMENT_MAX_CHARS ?? 12000),
  },
  teams: {
    tenantId: process.env.MS_GRAPH_TENANT_ID ?? '',
    clientId: process.env.MS_GRAPH_CLIENT_ID ?? '',
    clientSecret: process.env.MS_GRAPH_CLIENT_SECRET ?? '',
    organizerUserId: process.env.TEAMS_ORGANIZER_USER_ID ?? '',
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY ?? '',
    liveModel: process.env.GEMINI_LIVE_MODEL ?? 'gemini-3.8-live',
    voiceName: process.env.GEMINI_VOICE_NAME ?? 'Kore',
  },
  openRouter: {
    apiKey: process.env.OPENROUTER_API_KEY ?? '',
    baseUrl: (process.env.OPENROUTER_BASE_URL ?? 'https://openrouter.ai/api/v1').replace(/\/$/, ''),
    model: process.env.OPENROUTER_MODEL ?? 'meta/muse-ember-1.1',
  },
}
