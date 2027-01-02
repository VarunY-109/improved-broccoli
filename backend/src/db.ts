import { Pool } from 'pg'
import type { PoolClient } from 'pg'
import { config } from './config'
import { logger } from './logger'

// PostgreSQL (Azure Database for PostgreSQL in production, local Postgres in
// development). Timestamps are stored as ISO-8601 text supplied by the app so
// ordering/formatting matches the previous SQLite store exactly.
export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: Number(process.env.PGPOOL_MAX ?? 10),
  ...(config.databaseSsl ? { ssl: { rejectUnauthorized: true } } : {}),
})

pool.on('error', (error) => {
  logger.error({ err: error }, 'postgres pool error')
})

export async function initDatabase(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('fde', 'sme')),
      title TEXT NOT NULL,
      years_experience INTEGER,
      ai_tool_experience TEXT,
      domain TEXT,
      function_area TEXT,
      region TEXT,
      site TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      ado_epic_id TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS project_files (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      file_name TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS assessments (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
      created_by TEXT NOT NULL REFERENCES users(id),
      project_id TEXT REFERENCES projects(id),
      project_name TEXT,
      created_at TEXT NOT NULL,
      ado_story_id TEXT,
      ado_story_title TEXT,
      ado_source TEXT,
      md_file_name TEXT,
      md_title TEXT,
      audience_json TEXT,
      deleted_at TEXT,
      ai_insights_json TEXT,
      ai_insights_at TEXT,
      ai_overview_json TEXT,
      ai_overview_at TEXT
    );
    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('mcq', 'statement')),
      text TEXT NOT NULL,
      options_json TEXT NOT NULL DEFAULT '[]',
      audience_json TEXT,
      sort_order INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS submissions (
      id TEXT PRIMARY KEY,
      assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
      sme_id TEXT NOT NULL REFERENCES users(id),
      years_experience INTEGER NOT NULL,
      ai_tool_experience TEXT NOT NULL,
      domain TEXT,
      function_area TEXT,
      region TEXT,
      site TEXT,
      submitted_at TEXT NOT NULL,
      UNIQUE (assessment_id, sme_id)
    );
    CREATE TABLE IF NOT EXISTS answers (
      submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
      question_id TEXT NOT NULL,
      value_json TEXT NOT NULL,
      PRIMARY KEY (submission_id, question_id)
    );
    CREATE TABLE IF NOT EXISTS rationales (
      submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
      question_id TEXT NOT NULL,
      text TEXT NOT NULL,
      PRIMARY KEY (submission_id, question_id)
    );
    CREATE TABLE IF NOT EXISTS voice_sessions (
      id TEXT PRIMARY KEY,
      sme_id TEXT NOT NULL REFERENCES users(id),
      assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
      title TEXT NOT NULL DEFAULT '',
      provider TEXT NOT NULL DEFAULT 'gemini-live',
      model TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      current_question_id TEXT,
      years_experience INTEGER NOT NULL DEFAULT 0,
      ai_tool_experience TEXT NOT NULL DEFAULT 'basic',
      draft_answers_json TEXT NOT NULL DEFAULT '{}',
      rationales_json TEXT NOT NULL DEFAULT '{}',
      transcript_json TEXT NOT NULL DEFAULT '[]',
      day_key TEXT NOT NULL DEFAULT '',
      paused_at TEXT,
      deleted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      ended_at TEXT
    );
    ALTER TABLE users ADD COLUMN IF NOT EXISTS domain TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS function_area TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS region TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS site TEXT;
    ALTER TABLE assessments ADD COLUMN IF NOT EXISTS md_file_name TEXT;
    ALTER TABLE assessments ADD COLUMN IF NOT EXISTS md_title TEXT;
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS ado_epic_id TEXT;
    CREATE INDEX IF NOT EXISTS idx_project_files_project ON project_files (project_id, created_at);
    ALTER TABLE assessments ADD COLUMN IF NOT EXISTS project_id TEXT REFERENCES projects(id);
    ALTER TABLE assessments ADD COLUMN IF NOT EXISTS project_name TEXT;
    ALTER TABLE assessments ADD COLUMN IF NOT EXISTS audience_json TEXT;
    ALTER TABLE assessments ADD COLUMN IF NOT EXISTS deleted_at TEXT;
    CREATE TABLE IF NOT EXISTS mcp_keys (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_hash TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      last_used_at TEXT
    );
    ALTER TABLE assessments ADD COLUMN IF NOT EXISTS ai_insights_json TEXT;
    ALTER TABLE assessments ADD COLUMN IF NOT EXISTS ai_insights_at TEXT;
    ALTER TABLE assessments ADD COLUMN IF NOT EXISTS ai_overview_json TEXT;
    ALTER TABLE assessments ADD COLUMN IF NOT EXISTS ai_overview_at TEXT;
    CREATE INDEX IF NOT EXISTS idx_mcp_keys_user ON mcp_keys (user_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS assessment_versions (
      id TEXT PRIMARY KEY,
      assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
      version_number INTEGER NOT NULL,
      label TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      UNIQUE (assessment_id, version_number)
    );
    CREATE INDEX IF NOT EXISTS idx_assessment_versions_assessment
      ON assessment_versions (assessment_id, version_number DESC);
    ALTER TABLE questions ADD COLUMN IF NOT EXISTS audience_json TEXT;
    ALTER TABLE submissions ADD COLUMN IF NOT EXISTS domain TEXT;
    ALTER TABLE submissions ADD COLUMN IF NOT EXISTS function_area TEXT;
    ALTER TABLE submissions ADD COLUMN IF NOT EXISTS region TEXT;
    ALTER TABLE submissions ADD COLUMN IF NOT EXISTS site TEXT;
    ALTER TABLE voice_sessions
      ADD COLUMN IF NOT EXISTS rationales_json TEXT NOT NULL DEFAULT '{}';
    ALTER TABLE voice_sessions
      ADD COLUMN IF NOT EXISTS day_key TEXT NOT NULL DEFAULT '';
    ALTER TABLE voice_sessions
      ADD COLUMN IF NOT EXISTS paused_at TEXT;
    ALTER TABLE voice_sessions
      ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT '';
    ALTER TABLE voice_sessions
      ADD COLUMN IF NOT EXISTS deleted_at TEXT;
    CREATE TABLE IF NOT EXISTS assessment_drafts (
      assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
      sme_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day_key TEXT NOT NULL,
      current_index INTEGER NOT NULL DEFAULT 0,
      answers_json TEXT NOT NULL DEFAULT '{}',
      rationales_json TEXT NOT NULL DEFAULT '{}',
      years_experience TEXT NOT NULL DEFAULT '',
      ai_tool_experience TEXT NOT NULL DEFAULT 'basic',
      updated_at TEXT NOT NULL,
      PRIMARY KEY (assessment_id, sme_id)
    );
    CREATE TABLE IF NOT EXISTS voice_perspectives (
      id TEXT PRIMARY KEY,
      assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
      question_id TEXT NOT NULL,
      session_id TEXT NOT NULL REFERENCES voice_sessions(id) ON DELETE CASCADE,
      sme_id TEXT NOT NULL REFERENCES users(id),
      initial_value_json TEXT NOT NULL,
      post_value_json TEXT,
      counterpoint TEXT NOT NULL,
      response_summary TEXT NOT NULL,
      stance TEXT NOT NULL CHECK (stance IN ('held', 'adjusted', 'conditional')),
      conditions TEXT,
      created_at TEXT NOT NULL,
      UNIQUE (session_id, question_id)
    );
    CREATE TABLE IF NOT EXISTS epic_refresh_settings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      epic_id TEXT NOT NULL,
      interval_hours INTEGER NOT NULL CHECK (interval_hours >= 1 AND interval_hours <= 168),
      last_refreshed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_questions_assessment_order
      ON questions (assessment_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_submissions_assessment ON submissions (assessment_id);
    CREATE INDEX IF NOT EXISTS idx_answers_submission ON answers (submission_id);
    CREATE INDEX IF NOT EXISTS idx_rationales_submission ON rationales (submission_id);
    CREATE INDEX IF NOT EXISTS idx_voice_sessions_assessment_status
      ON voice_sessions (assessment_id, status);
    CREATE INDEX IF NOT EXISTS idx_voice_perspectives_assessment
      ON voice_perspectives (assessment_id, question_id);
  `)
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

export async function checkDatabase(): Promise<boolean> {
  try {
    await pool.query('SELECT 1')
    return true
  } catch {
    return false
  }
}

export async function closeDatabase(): Promise<void> {
  await pool.end()
}
