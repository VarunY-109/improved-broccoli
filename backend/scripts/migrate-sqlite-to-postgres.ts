import Database from 'better-sqlite3'
import path from 'node:path'
import { closeDatabase, initDatabase, pool } from '../src/db'
import { logger } from '../src/logger'

// One-off migration of the legacy SQLite store into PostgreSQL.
// Idempotent: rows are inserted with ON CONFLICT DO NOTHING, preserving ids
// and timestamps, so re-running it against a partially migrated DB is safe.
// Usage (from backend/): npx tsx scripts/migrate-sqlite-to-postgres.ts
// Override the source with SQLITE_PATH=/path/to/project1.sqlite.

type Row = Record<string, unknown>

function toIso(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value)
  // SQLite datetime('now') format 'YYYY-MM-DD HH:MM:SS' (UTC) -> ISO-8601.
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)) {
    return text.replace(' ', 'T') + 'Z'
  }
  return text || new Date().toISOString()
}

async function insertRows(table: string, columns: string[], rows: Row[]): Promise<number> {
  const placeholders = columns.map((_, index) => '$' + (index + 1)).join(', ')
  const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`
  let inserted = 0
  for (const row of rows) {
    const result = await pool.query(
      sql,
      columns.map((column) => row[column] ?? null),
    )
    inserted += result.rowCount ?? 0
  }
  return inserted
}

async function main(): Promise<void> {
  const sqlitePath = process.env.SQLITE_PATH ?? path.resolve(__dirname, '../data/project1.sqlite')
  await initDatabase()

  const sqlite = new Database(sqlitePath, { readonly: true })
  const hasTable = (name: string): boolean =>
    Boolean(
      sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(name),
    )
  const readRows = (name: string): Row[] =>
    hasTable(name) ? (sqlite.prepare(`SELECT * FROM ${name}`).all() as Row[]) : []

  const migrate = async (table: string, columns: string[], transform?: (row: Row) => Row) => {
    const rows = readRows(table).map((row) => (transform ? transform(row) : row))
    const inserted = await insertRows(table, columns, rows)
    logger.info({ table, found: rows.length, inserted }, 'migrated table')
  }

  await migrate(
    'users',
    [
      'id',
      'name',
      'email',
      'password_hash',
      'role',
      'title',
      'years_experience',
      'ai_tool_experience',
      'created_at',
    ],
    (row) => ({ ...row, created_at: toIso(row.created_at) }),
  )
  await migrate(
    'assessments',
    [
      'id',
      'title',
      'description',
      'status',
      'created_by',
      'created_at',
      'ado_story_id',
      'ado_story_title',
      'ado_source',
      'teams_meeting_id',
      'teams_meeting_title',
      'teams_source',
    ],
    (row) => ({ ...row, created_at: toIso(row.created_at) }),
  )
  await migrate('questions', ['id', 'assessment_id', 'type', 'text', 'options_json', 'sort_order'])
  await migrate(
    'submissions',
    ['id', 'assessment_id', 'sme_id', 'years_experience', 'ai_tool_experience', 'submitted_at'],
    (row) => ({ ...row, submitted_at: toIso(row.submitted_at) }),
  )
  await migrate('answers', ['submission_id', 'question_id', 'value_json'])
  await migrate('rationales', ['submission_id', 'question_id', 'text'])
  await migrate(
    'voice_sessions',
    [
      'id',
      'sme_id',
      'assessment_id',
      'provider',
      'model',
      'status',
      'current_question_id',
      'years_experience',
      'ai_tool_experience',
      'draft_answers_json',
      'transcript_json',
      'created_at',
      'updated_at',
      'ended_at',
    ],
    (row) => ({
      ...row,
      provider: row.provider ?? 'gemini-live',
      status: row.status ?? 'active',
      years_experience: row.years_experience ?? 0,
      ai_tool_experience: row.ai_tool_experience ?? 'basic',
      draft_answers_json: row.draft_answers_json ?? '{}',
      transcript_json: row.transcript_json ?? '[]',
      created_at: toIso(row.created_at),
      updated_at: toIso(row.updated_at),
      ended_at: row.ended_at ? toIso(row.ended_at) : null,
    }),
  )

  sqlite.close()
  logger.info('sqlite -> postgres migration complete')
}

main()
  .then(async () => {
    await closeDatabase()
    process.exit(0)
  })
  .catch(async (error) => {
    logger.fatal({ err: error }, 'migration failed')
    await closeDatabase().catch(() => undefined)
    process.exit(1)
  })
