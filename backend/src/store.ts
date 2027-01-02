import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import type { PoolClient } from 'pg'
import { pool, withTransaction } from './db'
import { fdesShareTeam, matchesAudience } from './profile'
import type {
  AiToolExperience,
  AnswerValue,
  Assessment,
  AudienceRule,
  AssessmentDraft,
  AssessmentStatus,
  AssessmentSummaryItem,
  EpicRefreshSetting,
  Project,
  ProjectFile,
  AssessmentVersion,
  McpKeyMetadata,
  AiBiasInsights,
  AiResponseOverview,
  PublicUser,
  Question,
  QuestionType,
  Role,
  StoredUser,
  Submission,
  VoicePerspective,
  PerspectiveStance,
  VoiceSession,
  VoiceSessionSummary,
  VoiceTranscriptEntry,
} from './types'

interface UserRow {
  id: string
  name: string
  email: string
  password_hash: string
  role: Role
  title: string
  years_experience: number | null
  ai_tool_experience: AiToolExperience | null
  domain: string | null
  function_area: string | null
  region: string | null
  site: string | null
}

interface ProjectRow {
  id: string
  name: string
  description: string
  ado_epic_id: string | null
  created_by: string
  created_at: string
}

function toProject(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    adoEpicId: row.ado_epic_id ?? null,
    createdBy: row.created_by,
    createdAt: row.created_at,
  }
}

export async function createProject(
  input: { name: string; description?: string },
  createdBy: string,
): Promise<Project> {
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  await pool.query(
    'INSERT INTO projects (id, name, description, created_by, created_at) VALUES ($1, $2, $3, $4, $5)',
    [id, input.name, input.description ?? '', createdBy, createdAt],
  )
  return {
    id,
    name: input.name,
    description: input.description ?? '',
    adoEpicId: null,
    createdBy,
    createdAt,
  }
}

export async function setProjectEpic(id: string, epicId: string): Promise<Project | undefined> {
  const { rows } = await pool.query<ProjectRow>(
    'UPDATE projects SET ado_epic_id = $2 WHERE id = $1 RETURNING *',
    [id, epicId],
  )
  return rows[0] ? toProject(rows[0]) : undefined
}

export async function getProjectById(id: string): Promise<Project | undefined> {
  const { rows } = await pool.query<ProjectRow>('SELECT * FROM projects WHERE id = $1', [id])
  return rows[0] ? toProject(rows[0]) : undefined
}

/** Own projects plus those shared within the same FDE domain + function team. */
interface ProjectFileRow {
  id: string
  project_id: string
  file_name: string
  title: string
  content: string
  created_by: string
  created_at: string
}

function toProjectFile(row: ProjectFileRow): ProjectFile {
  return {
    id: row.id,
    projectId: row.project_id,
    fileName: row.file_name,
    title: row.title ?? '',
    content: row.content ?? '',
    createdBy: row.created_by,
    createdAt: row.created_at,
  }
}

export async function listProjectFiles(projectId: string): Promise<ProjectFile[]> {
  const { rows } = await pool.query<ProjectFileRow>(
    'SELECT * FROM project_files WHERE project_id = $1 ORDER BY created_at ASC',
    [projectId],
  )
  return rows.map(toProjectFile)
}

export async function createProjectFile(
  projectId: string,
  input: { fileName: string; title?: string; content: string },
  createdBy: string,
): Promise<ProjectFile> {
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  const { rows } = await pool.query<ProjectFileRow>(
    `INSERT INTO project_files (id, project_id, file_name, title, content, created_by, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [id, projectId, input.fileName, input.title ?? '', input.content, createdBy, createdAt],
  )
  return toProjectFile(rows[0])
}

export async function deleteProjectFile(projectId: string, fileId: string): Promise<boolean> {
  const result = await pool.query('DELETE FROM project_files WHERE project_id = $1 AND id = $2', [
    projectId,
    fileId,
  ])
  return (result.rowCount ?? 0) > 0
}

export async function listProjectsForUser(user: PublicUser): Promise<Project[]> {
  const { rows } = await pool.query<ProjectRow>(
    `SELECT p.* FROM projects p
     JOIN users creator ON creator.id = p.created_by
     WHERE p.created_by = $1
        OR (creator.domain IS NOT NULL AND creator.domain = $2
            AND creator.function_area IS NOT NULL AND creator.function_area = $3)
     ORDER BY p.created_at DESC`,
    [user.id, user.domain ?? null, user.functionArea ?? null],
  )
  return rows.map(toProject)
}

interface AssessmentRow {
  id: string
  title: string
  description: string
  status: AssessmentStatus
  created_by: string
  project_id: string | null
  project_name: string | null
  ado_story_id: string | null
  ado_story_title: string | null
  ado_source: string | null
  md_file_name: string | null
  md_title: string | null
  audience_json: string | null
  created_at: string
}

interface QuestionRow {
  id: string
  assessment_id: string
  type: QuestionType
  text: string
  options_json: string
  audience_json: string | null
  sort_order: number
}

export interface CreateQuestionInput {
  type: QuestionType
  text: string
  options?: string[]
  audience?: AudienceRule | null
}

export interface CreateAssessmentInput {
  title: string
  description: string
  status: AssessmentStatus
  questions: CreateQuestionInput[]
  adoStoryId?: string
  adoStoryTitle?: string
  adoSource?: 'demo' | 'ado'
  mdFileName?: string
  mdTitle?: string
  projectId?: string
  projectName?: string
  audience?: AudienceRule | null
}

function parseAudience(value: string | null | undefined): AudienceRule | null {
  if (!value) return null
  try {
    const parsed = JSON.parse(value) as AudienceRule
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function audienceJson(rule: AudienceRule | null | undefined): string | null {
  if (!rule) return null
  const hasAny =
    (rule.domains?.length ?? 0) > 0 ||
    (rule.functionAreas?.length ?? 0) > 0 ||
    (rule.regions?.length ?? 0) > 0 ||
    (rule.sites?.length ?? 0) > 0 ||
    (rule.aiLevels?.length ?? 0) > 0 ||
    (rule.minYears !== null && rule.minYears !== undefined)
  return hasAny ? JSON.stringify(rule) : null
}

/** Questions an SME may see: per-question audience must also match (AND). */
export function visibleQuestionsForSme(assessment: Assessment, sme: PublicUser): Question[] {
  if (!matchesAudience(sme, assessment.audience)) return []
  return assessment.questions.filter((question) => matchesAudience(sme, question.audience))
}

export function assessmentVisibleToUser(
  assessment: Assessment,
  user: PublicUser,
  creator?: PublicUser | null,
): boolean {
  if (user.role === 'sme') {
    return assessment.status === 'published' && matchesAudience(user, assessment.audience)
  }
  if (assessment.createdBy === user.id) return true
  return creator ? fdesShareTeam(user, creator) : false
}

function toStoredUser(row: UserRow): StoredUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    title: row.title,
    yearsExperience: row.years_experience,
    aiToolExperience: row.ai_tool_experience,
    domain: row.domain ?? null,
    functionArea: row.function_area ?? null,
    region: row.region ?? null,
    site: row.site ?? null,
    passwordHash: row.password_hash,
  }
}

export function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    title: user.title,
    yearsExperience: user.yearsExperience,
    aiToolExperience: user.aiToolExperience,
    domain: user.domain ?? null,
    functionArea: user.functionArea ?? null,
    region: user.region ?? null,
    site: user.site ?? null,
  }
}

export interface ProfilePatch {
  name: string
  title: string
  yearsExperience: number | null
  aiToolExperience: AiToolExperience | null
  domain: string | null
  functionArea: string | null
  region: string | null
  site: string | null
}

export async function updateUserProfile(
  id: string,
  patch: ProfilePatch,
): Promise<StoredUser | undefined> {
  const { rows } = await pool.query<UserRow>(
    `UPDATE users
     SET name = $2, title = $3, years_experience = $4, ai_tool_experience = $5,
         domain = $6, function_area = $7, region = $8, site = $9
     WHERE id = $1
     RETURNING *`,
    [
      id,
      patch.name,
      patch.title,
      patch.yearsExperience,
      patch.aiToolExperience,
      patch.domain,
      patch.functionArea,
      patch.region,
      patch.site,
    ],
  )
  return rows[0] ? toStoredUser(rows[0]) : undefined
}

export async function listUsersForFde(): Promise<PublicUser[]> {
  const { rows } = await pool.query<UserRow>('SELECT * FROM users ORDER BY role, name ASC')
  return rows.map((row) => toPublicUser(toStoredUser(row)))
}

export async function findUserByEmail(email: string): Promise<StoredUser | undefined> {
  const { rows } = await pool.query<UserRow>('SELECT * FROM users WHERE email = $1', [
    email.toLowerCase(),
  ])
  return rows[0] ? toStoredUser(rows[0]) : undefined
}

export async function findUserById(id: string): Promise<StoredUser | undefined> {
  const { rows } = await pool.query<UserRow>('SELECT * FROM users WHERE id = $1', [id])
  return rows[0] ? toStoredUser(rows[0]) : undefined
}

async function listQuestions(assessmentId: string): Promise<Question[]> {
  const { rows } = await pool.query<QuestionRow>(
    'SELECT * FROM questions WHERE assessment_id = $1 ORDER BY sort_order ASC',
    [assessmentId],
  )
  return rows.map(toQuestion)
}

function toQuestion(row: QuestionRow): Question {
  return {
    id: row.id,
    type: row.type,
    text: row.text,
    options: JSON.parse(row.options_json) as string[],
    audience: parseAudience(row.audience_json),
  }
}

function toAssessment(row: AssessmentRow, questions: Question[]): Assessment {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    createdBy: row.created_by,
    projectId: row.project_id ?? null,
    projectName: row.project_name ?? null,
    adoStoryId: row.ado_story_id,
    adoStoryTitle: row.ado_story_title,
    adoSource: row.ado_source,
    mdFileName: row.md_file_name ?? null,
    mdTitle: row.md_title ?? null,
    audience: parseAudience(row.audience_json),
    questions,
    createdAt: row.created_at,
  }
}

export async function listAssessmentsForUser(user: PublicUser): Promise<AssessmentSummaryItem[]> {
  // FDEs see their own questionnaires plus those shared within the same
  // domain + function (team). SMEs only see published questionnaires whose
  // whole-survey audience matches their profile (filtered below).
  const { rows } = await pool.query<AssessmentRow & { submission_count: number }>(
    `SELECT a.*, COALESCE(c.cnt, 0)::int AS submission_count
     FROM assessments a
     LEFT JOIN (
       SELECT assessment_id, COUNT(*) AS cnt FROM submissions GROUP BY assessment_id
     ) c ON c.assessment_id = a.id
     LEFT JOIN users creator ON creator.id = a.created_by
     WHERE a.deleted_at IS NULL
       AND (($1 = 'sme' AND a.status = 'published')
        OR ($1 = 'fde' AND (a.created_by = $2
             OR (creator.domain IS NOT NULL AND creator.domain = $3
                 AND creator.function_area IS NOT NULL AND creator.function_area = $4))))
     ORDER BY a.created_at DESC`,
    [user.role, user.id, user.domain ?? null, user.functionArea ?? null],
  )
  if (rows.length === 0) return []

  const { rows: questionRows } = await pool.query<QuestionRow>(
    'SELECT * FROM questions WHERE assessment_id = ANY($1::text[]) ORDER BY assessment_id, sort_order',
    [rows.map((row) => row.id)],
  )
  const questionsByAssessment = new Map<string, Question[]>()
  for (const row of questionRows) {
    const list = questionsByAssessment.get(row.assessment_id) ?? []
    list.push(toQuestion(row))
    questionsByAssessment.set(row.assessment_id, list)
  }

  const submittedIds = new Set<string>()
  if (user.role === 'sme') {
    const { rows: mine } = await pool.query<{ assessment_id: string }>(
      'SELECT assessment_id FROM submissions WHERE sme_id = $1',
      [user.id],
    )
    for (const row of mine) submittedIds.add(row.assessment_id)
  }

  const items = rows.map((row) => {
    const full = toAssessment(row, questionsByAssessment.get(row.id) ?? [])
    const visibleQuestions =
      user.role === 'sme' ? visibleQuestionsForSme(full, user) : full.questions
    return {
      ...full,
      questions: visibleQuestions,
      questionCount: visibleQuestions.length,
      submissionCount: Number(row.submission_count),
      submittedByMe: submittedIds.has(row.id),
    }
  })
  // SMEs: drop questionnaires whose whole-survey audience does not match.
  return user.role === 'sme' ? items.filter((item) => matchesAudience(user, item.audience)) : items
}

export async function getAssessmentById(id: string): Promise<Assessment | undefined> {
  const { rows } = await pool.query<AssessmentRow>('SELECT * FROM assessments WHERE id = $1', [id])
  if (!rows[0]) return undefined
  return toAssessment(rows[0], await listQuestions(id))
}

export async function getAssessmentSummaryItem(
  id: string,
  smeId?: string,
): Promise<AssessmentSummaryItem | undefined> {
  const assessment = await getAssessmentById(id)
  if (!assessment) return undefined
  const { rows } = await pool.query<{ c: string }>(
    'SELECT COUNT(*) AS c FROM submissions WHERE assessment_id = $1',
    [id],
  )
  let submittedByMe = false
  if (smeId) {
    const { rows: mine } = await pool.query(
      'SELECT id FROM submissions WHERE assessment_id = $1 AND sme_id = $2',
      [id, smeId],
    )
    submittedByMe = mine.length > 0
  }
  return {
    ...assessment,
    questionCount: assessment.questions.length,
    submissionCount: Number(rows[0]?.c ?? 0),
    submittedByMe,
  }
}

export async function createAssessment(
  input: CreateAssessmentInput,
  createdBy: string,
): Promise<Assessment> {
  const id = crypto.randomUUID()
  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO assessments
         (id, title, description, status, created_by, project_id, project_name, created_at,
          ado_story_id, ado_story_title, ado_source,
          md_file_name, md_title, audience_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        id,
        input.title,
        input.description,
        input.status,
        createdBy,
        input.projectId ?? null,
        input.projectName ?? null,
        new Date().toISOString(),
        input.adoStoryId ?? null,
        input.adoStoryTitle ?? null,
        input.adoSource ?? null,
        input.mdFileName ?? null,
        input.mdTitle ?? null,
        audienceJson(input.audience),
      ],
    )
    for (const [index, question] of input.questions.entries()) {
      await client.query(
        'INSERT INTO questions (id, assessment_id, type, text, options_json, audience_json, sort_order) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [
          crypto.randomUUID(),
          id,
          question.type,
          question.text,
          JSON.stringify(question.type === 'mcq' ? (question.options ?? []) : []),
          audienceJson(question.audience),
          index,
        ],
      )
    }
  })
  const created = await getAssessmentById(id)
  if (!created) throw new Error('Failed to create assessment')
  await createAssessmentVersion(id, 'Created', createdBy)
  return created
}

const ARCHIVE_RETENTION_DAYS = 30

export async function purgeExpiredArchivedAssessments(): Promise<void> {
  const cutoff = new Date(Date.now() - ARCHIVE_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString()
  await pool.query('DELETE FROM assessments WHERE deleted_at IS NOT NULL AND deleted_at < $1', [
    cutoff,
  ])
}

export async function listArchivedAssessmentsForUser(
  user: PublicUser,
): Promise<AssessmentSummaryItem[]> {
  const { rows } = await pool.query<AssessmentRow & { submission_count: number }>(
    `SELECT a.*, COALESCE(c.cnt, 0)::int AS submission_count
     FROM assessments a
     LEFT JOIN (
       SELECT assessment_id, COUNT(*) AS cnt FROM submissions GROUP BY assessment_id
     ) c ON c.assessment_id = a.id
     LEFT JOIN users creator ON creator.id = a.created_by
     WHERE a.deleted_at IS NOT NULL
       AND (a.created_by = $1
         OR (creator.domain IS NOT NULL AND creator.domain = $2
             AND creator.function_area IS NOT NULL AND creator.function_area = $3))
     ORDER BY a.deleted_at DESC`,
    [user.id, user.domain ?? null, user.functionArea ?? null],
  )
  if (rows.length === 0) return []
  const { rows: questionRows } = await pool.query<QuestionRow>(
    'SELECT * FROM questions WHERE assessment_id = ANY($1::text[]) ORDER BY assessment_id, sort_order',
    [rows.map((row) => row.id)],
  )
  const questionsByAssessment = new Map<string, Question[]>()
  for (const row of questionRows) {
    const list = questionsByAssessment.get(row.assessment_id) ?? []
    list.push(toQuestion(row))
    questionsByAssessment.set(row.assessment_id, list)
  }
  return rows.map((row) => {
    const full = toAssessment(row, questionsByAssessment.get(row.id) ?? [])
    return {
      ...full,
      questionCount: full.questions.length,
      submissionCount: Number(row.submission_count),
      submittedByMe: false,
    }
  })
}

export async function archiveAssessment(id: string): Promise<void> {
  await pool.query('UPDATE assessments SET deleted_at = $2 WHERE id = $1', [
    id,
    new Date().toISOString(),
  ])
}

export async function restoreAssessment(id: string): Promise<void> {
  await pool.query('UPDATE assessments SET deleted_at = NULL WHERE id = $1', [id])
}

export async function updateAssessmentProject(
  id: string,
  projectId: string | null,
  projectName: string | null,
): Promise<void> {
  await pool.query('UPDATE assessments SET project_id = $2, project_name = $3 WHERE id = $1', [
    id,
    projectId,
    projectName,
  ])
}

export async function updateAssessmentAudience(
  id: string,
  audience: AudienceRule | null,
): Promise<void> {
  await pool.query('UPDATE assessments SET audience_json = $2 WHERE id = $1', [
    id,
    audienceJson(audience),
  ])
}

export async function updateAssessmentStatus(id: string, status: AssessmentStatus): Promise<void> {
  await pool.query('UPDATE assessments SET status = $2 WHERE id = $1', [id, status])
}

export async function countSubmissions(assessmentId: string): Promise<number> {
  const { rows } = await pool.query<{ c: string }>(
    'SELECT COUNT(*) AS c FROM submissions WHERE assessment_id = $1',
    [assessmentId],
  )
  return Number(rows[0]?.c ?? 0)
}

interface VersionRow {
  id: string
  assessment_id: string
  version_number: number
  label: string
  snapshot_json: string
  created_by: string
  created_at: string
}

function toAssessmentVersion(row: VersionRow): AssessmentVersion {
  return {
    id: row.id,
    assessmentId: row.assessment_id,
    versionNumber: row.version_number,
    label: row.label,
    createdBy: row.created_by,
    createdAt: row.created_at,
  }
}

interface AssessmentSnapshot {
  title: string
  description: string
  status: AssessmentStatus
  projectId: string | null
  projectName: string | null
  audience: AudienceRule | null
  adoStoryId: string | null
  adoStoryTitle: string | null
  adoSource: string | null
  mdFileName: string | null
  mdTitle: string | null
  questions: {
    id: string
    type: QuestionType
    text: string
    options: string[]
    audience: AudienceRule | null
  }[]
}

export async function listAssessmentVersions(assessmentId: string): Promise<AssessmentVersion[]> {
  const { rows } = await pool.query<VersionRow>(
    'SELECT * FROM assessment_versions WHERE assessment_id = $1 ORDER BY version_number DESC',
    [assessmentId],
  )
  return rows.map(toAssessmentVersion)
}

export async function createAssessmentVersion(
  assessmentId: string,
  label: string,
  createdBy: string,
): Promise<AssessmentVersion> {
  const assessment = await getAssessmentById(assessmentId)
  if (!assessment) throw new Error('Assessment not found for version snapshot')
  const snapshot: AssessmentSnapshot = {
    title: assessment.title,
    description: assessment.description,
    status: assessment.status,
    projectId: assessment.projectId,
    projectName: assessment.projectName,
    audience: assessment.audience,
    adoStoryId: assessment.adoStoryId,
    adoStoryTitle: assessment.adoStoryTitle,
    adoSource: assessment.adoSource,
    mdFileName: assessment.mdFileName,
    mdTitle: assessment.mdTitle,
    questions: assessment.questions.map((question) => ({
      id: question.id,
      type: question.type,
      text: question.text,
      options: question.options,
      audience: question.audience,
    })),
  }
  const next = await pool.query<{ n: number }>(
    'SELECT COALESCE(MAX(version_number), 0) + 1 AS n FROM assessment_versions WHERE assessment_id = $1',
    [assessmentId],
  )
  const versionNumber = Number(next.rows[0]?.n ?? 1)
  const { rows } = await pool.query<VersionRow>(
    `INSERT INTO assessment_versions
       (id, assessment_id, version_number, label, snapshot_json, created_by, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [
      crypto.randomUUID(),
      assessmentId,
      versionNumber,
      label,
      JSON.stringify(snapshot),
      createdBy,
      new Date().toISOString(),
    ],
  )
  return toAssessmentVersion(rows[0])
}

export async function restoreAssessmentVersion(
  assessmentId: string,
  versionId: string,
  options: { allowProjectMove: boolean },
): Promise<Assessment | undefined> {
  const versionResult = await pool.query<VersionRow>(
    'SELECT * FROM assessment_versions WHERE id = $1 AND assessment_id = $2',
    [versionId, assessmentId],
  )
  const version = versionResult.rows[0]
  if (!version) return undefined
  const snapshot = JSON.parse(version.snapshot_json) as AssessmentSnapshot
  const current = await getAssessmentById(assessmentId)
  if (!current) return undefined
  const projectId = options.allowProjectMove ? snapshot.projectId : current.projectId
  const projectName = options.allowProjectMove ? snapshot.projectName : current.projectName
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE assessments
       SET title = $2, description = $3, status = $4, audience_json = $5,
           project_id = $6, project_name = $7,
           ado_story_id = $8, ado_story_title = $9, ado_source = $10,
           md_file_name = $11, md_title = $12
       WHERE id = $1`,
      [
        assessmentId,
        snapshot.title,
        snapshot.description,
        snapshot.status,
        audienceJson(snapshot.audience),
        projectId,
        projectName,
        snapshot.adoStoryId ?? null,
        snapshot.adoStoryTitle ?? null,
        snapshot.adoSource ?? null,
        snapshot.mdFileName ?? null,
        snapshot.mdTitle ?? null,
      ],
    )
    await client.query('DELETE FROM questions WHERE assessment_id = $1', [assessmentId])
    for (const [index, question] of snapshot.questions.entries()) {
      await client.query(
        'INSERT INTO questions (id, assessment_id, type, text, options_json, audience_json, sort_order) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [
          question.id,
          assessmentId,
          question.type,
          question.text,
          JSON.stringify(question.options ?? []),
          audienceJson(question.audience),
          index,
        ],
      )
    }
  })
  return getAssessmentById(assessmentId)
}

export async function hasSubmission(assessmentId: string, smeId: string): Promise<boolean> {
  const { rows } = await pool.query(
    'SELECT id FROM submissions WHERE assessment_id = $1 AND sme_id = $2',
    [assessmentId, smeId],
  )
  return rows.length > 0
}

export async function createSubmission(input: {
  assessmentId: string
  smeId: string
  yearsExperience: number
  aiToolExperience: AiToolExperience
  domain?: string | null
  functionArea?: string | null
  region?: string | null
  site?: string | null
  answers: Record<string, AnswerValue>
  rationales?: Record<string, string>
}): Promise<Submission> {
  const id = crypto.randomUUID()
  const submittedAt = new Date().toISOString()
  const rationales: Record<string, string> = {}
  for (const [questionId, text] of Object.entries(input.rationales ?? {})) {
    const trimmed = text.trim()
    if (trimmed) rationales[questionId] = trimmed
  }
  await withTransaction(async (client) => {
    await client.query(
      'INSERT INTO submissions (id, assessment_id, sme_id, years_experience, ai_tool_experience, domain, function_area, region, site, submitted_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
      [
        id,
        input.assessmentId,
        input.smeId,
        input.yearsExperience,
        input.aiToolExperience,
        input.domain ?? null,
        input.functionArea ?? null,
        input.region ?? null,
        input.site ?? null,
        submittedAt,
      ],
    )
    for (const [questionId, value] of Object.entries(input.answers)) {
      await client.query(
        'INSERT INTO answers (submission_id, question_id, value_json) VALUES ($1, $2, $3)',
        [id, questionId, JSON.stringify(value)],
      )
    }
    for (const [questionId, text] of Object.entries(rationales)) {
      await client.query(
        'INSERT INTO rationales (submission_id, question_id, text) VALUES ($1, $2, $3)',
        [id, questionId, text],
      )
    }
  })
  return {
    id,
    assessmentId: input.assessmentId,
    smeId: input.smeId,
    yearsExperience: input.yearsExperience,
    aiToolExperience: input.aiToolExperience,
    domain: input.domain ?? null,
    functionArea: input.functionArea ?? null,
    region: input.region ?? null,
    site: input.site ?? null,
    answers: input.answers,
    rationales,
    submittedAt,
  }
}

interface SubmissionRow {
  id: string
  assessment_id: string
  sme_id: string
  years_experience: number
  ai_tool_experience: AiToolExperience
  domain: string | null
  function_area: string | null
  region: string | null
  site: string | null
  submitted_at: string
}

export async function listSubmissions(assessmentId: string): Promise<Submission[]> {
  const { rows: submissionRows } = await pool.query<SubmissionRow>(
    'SELECT * FROM submissions WHERE assessment_id = $1 ORDER BY submitted_at ASC',
    [assessmentId],
  )
  if (submissionRows.length === 0) return []
  const { rows: answerRows } = await pool.query<{
    submission_id: string
    question_id: string
    value_json: string
  }>(
    `SELECT a.submission_id, a.question_id, a.value_json FROM answers a
     JOIN submissions s ON s.id = a.submission_id WHERE s.assessment_id = $1`,
    [assessmentId],
  )
  const { rows: rationaleRows } = await pool.query<{
    submission_id: string
    question_id: string
    text: string
  }>(
    `SELECT r.submission_id, r.question_id, r.text FROM rationales r
     JOIN submissions s ON s.id = r.submission_id WHERE s.assessment_id = $1`,
    [assessmentId],
  )
  const answersBySubmission = new Map<string, Record<string, AnswerValue>>()
  for (const row of answerRows) {
    const record = answersBySubmission.get(row.submission_id) ?? {}
    record[row.question_id] = JSON.parse(row.value_json) as AnswerValue
    answersBySubmission.set(row.submission_id, record)
  }
  const rationalesBySubmission = new Map<string, Record<string, string>>()
  for (const row of rationaleRows) {
    const record = rationalesBySubmission.get(row.submission_id) ?? {}
    record[row.question_id] = row.text
    rationalesBySubmission.set(row.submission_id, record)
  }
  return submissionRows.map((row) => ({
    id: row.id,
    assessmentId: row.assessment_id,
    smeId: row.sme_id,
    yearsExperience: row.years_experience,
    aiToolExperience: row.ai_tool_experience,
    domain: row.domain ?? null,
    functionArea: row.function_area ?? null,
    region: row.region ?? null,
    site: row.site ?? null,
    answers: answersBySubmission.get(row.id) ?? {},
    rationales: rationalesBySubmission.get(row.id) ?? {},
    submittedAt: row.submitted_at,
  }))
}

export async function listVoiceEvidenceQuotes(assessmentId: string, limit = 20): Promise<string[]> {
  const { rows } = await pool.query<{ transcript_json: string }>(
    "SELECT transcript_json FROM voice_sessions WHERE assessment_id = $1 AND status IN ('completed', 'ended') AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 10",
    [assessmentId],
  )
  const quotes: string[] = []
  for (const row of rows) {
    const transcript = JSON.parse(row.transcript_json) as VoiceSession['transcript']
    for (const entry of transcript) {
      if (entry.role !== 'sme') continue
      const text = entry.text.trim().replace(/\s+/g, ' ')
      if (text.length < 40) continue
      quotes.push(text.length > 500 ? text.slice(0, 497).trimEnd() + '…' : text)
      if (quotes.length >= limit) return quotes
    }
  }
  return quotes
}

interface SeedUser {
  name: string
  email: string
  password: string
  role: Role
  title: string
  yearsExperience: number | null
  aiToolExperience: AiToolExperience | null
  domain: string
  functionArea: string
  region: string
  site: string
}

// Demo-only seed accounts for iteration 1. Replace with a real user-management flow later.
const seedUsers: SeedUser[] = [
  {
    name: 'Aarav Mehta',
    email: 'fde@demo.local',
    password: 'Fde@123',
    role: 'fde',
    title: 'Forward Deployed Engineer',
    yearsExperience: null,
    aiToolExperience: 'regular',
    domain: 'Manufacturing',
    functionArea: 'Operations',
    region: 'EMEA',
    site: 'Head Office',
  },
  {
    name: 'Priya Nair',
    email: 'sme@demo.local',
    password: 'Sme@123',
    role: 'sme',
    title: 'SME — Operations',
    yearsExperience: 12,
    aiToolExperience: 'regular',
    domain: 'Manufacturing',
    functionArea: 'Operations',
    region: 'APAC',
    site: 'Plant / Site A',
  },
  {
    name: 'Rohan Verma',
    email: 'sme2@demo.local',
    password: 'Sme@123',
    role: 'sme',
    title: 'SME — Field Service',
    yearsExperience: 4,
    aiToolExperience: 'basic',
    domain: 'Manufacturing',
    functionArea: 'Engineering',
    region: 'EMEA',
    site: 'Customer Site',
  },
]

const seedQuestions: CreateQuestionInput[] = [
  {
    type: 'mcq',
    text: 'How do you usually complete this task in practice?',
    options: [
      'I follow the documented process exactly',
      'I follow it, with frequent practical workarounds',
      'I mostly rely on my own experience',
      'It varies a lot from case to case',
    ],
  },
  {
    type: 'statement',
    text: 'The documented process describes the real work accurately enough for a newcomer to follow.',
  },
  {
    type: 'statement',
    text: 'Exceptions and non-standard cases are a common part of this work.',
  },
  {
    type: 'statement',
    text: 'Most steps in this process could be automated without human judgement.',
  },
  {
    type: 'mcq',
    text: 'What most often blocks the work from going smoothly?',
    options: [
      'Missing or late information',
      'System or access issues',
      'Judgement needed for exceptions',
      'Approvals and hand-offs',
      'Nothing much — it usually runs fine',
    ],
  },
  {
    type: 'statement',
    text: 'I am confident my answers above reflect how this work actually happens day to day.',
  },
]

const DEMO_ASSESSMENT_TITLE = 'Process discovery — how the work really gets done'

interface PriorSmeSeed {
  name: string
  email: string
  title: string
  yearsExperience: number
  aiToolExperience: AiToolExperience
  domain: string
  functionArea: string
  region: string
  site: string
  answers: { value: AnswerValue; rationale?: string }[]
}

// Synthetic earlier SMEs on the demo questionnaire. They are separate accounts
// from the login demo users so sme@demo.local / sme2@demo.local can still run
// a (voice) interview and encounter these prior perspectives.
const priorSmeSeeds: PriorSmeSeed[] = [
  {
    name: 'Meera Iyer',
    email: 'prior.sme1@demo.local',
    title: 'SME — Operations',
    yearsExperience: 15,
    aiToolExperience: 'advanced',
    domain: 'Manufacturing',
    functionArea: 'Operations',
    region: 'APAC',
    site: 'Plant / Site A',
    answers: [
      {
        value: 'I mostly rely on my own experience',
        rationale:
          'The written steps are out of date; experienced people know which checks to skip when systems are slow.',
      },
      {
        value: 2,
        rationale:
          'The guide misses the common workarounds, so a newcomer following it strictly will get stuck.',
      },
      {
        value: 5,
        rationale: 'Nearly every case has a missing document or a rush exception.',
      },
      {
        value: 3,
        rationale:
          'Simple cases could be automated, but exceptions need a person who knows the history.',
      },
      {
        value: 'Judgement needed for exceptions',
        rationale: 'When an exception comes in, someone with experience has to decide what to do.',
      },
      {
        value: 4,
        rationale: 'I know what really happens because I handle the unusual cases.',
      },
    ],
  },
  {
    name: 'Daniel Okafor',
    email: 'prior.sme2@demo.local',
    title: 'SME — Field Service',
    yearsExperience: 3,
    aiToolExperience: 'basic',
    domain: 'Manufacturing',
    functionArea: 'Engineering',
    region: 'EMEA',
    site: 'Customer Site',
    answers: [
      {
        value: 'I follow the documented process exactly',
        rationale: 'I stick to the checklist because nobody has shown me which shortcuts are safe.',
      },
      {
        value: 5,
        rationale: 'The guide is clear enough for a new joiner to follow step by step.',
      },
      {
        value: 3,
        rationale: 'Some cases are standard; exceptions happen but they are not the majority.',
      },
      {
        value: 2,
        rationale: 'Most steps still need a person to check context and approvals.',
      },
      {
        value: 'Missing or late information',
        rationale: 'Most delays come from waiting for information before the work can start.',
      },
      {
        value: 4,
        rationale: 'I answered based on the cases I have handled myself.',
      },
    ],
  },
]

async function seedPriorDemoSubmissions(client: PoolClient, assessmentId: string): Promise<void> {
  const questionResult = await client.query<{
    id: string
    type: QuestionType
    options_json: string
  }>(
    'SELECT id, type, options_json FROM questions WHERE assessment_id = $1 ORDER BY sort_order ASC',
    [assessmentId],
  )
  const questions = questionResult.rows
  if (questions.length < priorSmeSeeds[0].answers.length) return

  for (const prior of priorSmeSeeds) {
    let userId: string | undefined
    const existingUser = await client.query<{ id: string }>(
      'SELECT id FROM users WHERE email = $1',
      [prior.email],
    )
    userId = existingUser.rows[0]?.id
    if (!userId) {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO users
           (id, name, email, password_hash, role, title, years_experience, ai_tool_experience,
            domain, function_area, region, site, created_at)
         VALUES ($1, $2, $3, $4, 'sme', $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
         RETURNING id`,
        [
          crypto.randomUUID(),
          prior.name,
          prior.email,
          await bcrypt.hash(crypto.randomUUID(), 10),
          prior.title,
          prior.yearsExperience,
          prior.aiToolExperience,
          prior.domain,
          prior.functionArea,
          prior.region,
          prior.site,
          new Date().toISOString(),
        ],
      )
      userId = inserted.rows[0]?.id
    }
    if (!userId) continue

    const existingSubmission = await client.query(
      'SELECT id FROM submissions WHERE assessment_id = $1 AND sme_id = $2',
      [assessmentId, userId],
    )
    if (existingSubmission.rows.length > 0) continue

    const submissionId = crypto.randomUUID()
    await client.query(
      'INSERT INTO submissions (id, assessment_id, sme_id, years_experience, ai_tool_experience, domain, function_area, region, site, submitted_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
      [
        submissionId,
        assessmentId,
        userId,
        prior.yearsExperience,
        prior.aiToolExperience,
        prior.domain,
        prior.functionArea,
        prior.region,
        prior.site,
        new Date().toISOString(),
      ],
    )
    for (const [index, seeded] of prior.answers.entries()) {
      const question = questions[index]
      if (!question) continue
      let value: AnswerValue = seeded.value
      if (question.type === 'mcq') {
        const options = JSON.parse(question.options_json) as string[]
        if (!options.includes(String(value))) {
          if (!options[0]) continue
          value = options[0]
        }
      } else if (typeof value !== 'number') {
        continue
      }
      await client.query(
        'INSERT INTO answers (submission_id, question_id, value_json) VALUES ($1, $2, $3)',
        [submissionId, question.id, JSON.stringify(value)],
      )
      if (seeded.rationale) {
        await client.query(
          'INSERT INTO rationales (submission_id, question_id, text) VALUES ($1, $2, $3)',
          [submissionId, question.id, seeded.rationale],
        )
      }
    }
  }
}

// Seeding runs under a Postgres advisory lock so several replicas booting at
// once cannot double-seed (the old SQLite file made this a non-issue).
export async function seedDatabase(): Promise<void> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(987654321)')
    const userCount = await client.query<{ c: string }>('SELECT COUNT(*) AS c FROM users')
    if (Number(userCount.rows[0]?.c ?? 0) === 0) {
      for (const user of seedUsers) {
        await client.query(
          'INSERT INTO users (id, name, email, password_hash, role, title, years_experience, ai_tool_experience, domain, function_area, region, site, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) ON CONFLICT DO NOTHING',
          [
            crypto.randomUUID(),
            user.name,
            user.email,
            await bcrypt.hash(user.password, 10),
            user.role,
            user.title,
            user.yearsExperience,
            user.aiToolExperience,
            user.domain,
            user.functionArea,
            user.region,
            user.site,
            new Date().toISOString(),
          ],
        )
      }
    }
    let demoAssessmentId = ''
    const assessmentCount = await client.query<{ c: string }>(
      'SELECT COUNT(*) AS c FROM assessments',
    )
    if (Number(assessmentCount.rows[0]?.c ?? 0) === 0) {
      const fde = await client.query<{ id: string }>(
        "SELECT id FROM users WHERE email = 'fde@demo.local'",
      )
      const fdeId = fde.rows[0]?.id
      if (!fdeId) throw new Error('Seed FDE user missing')
      demoAssessmentId = crypto.randomUUID()
      await client.query(
        `INSERT INTO assessments (id, title, description, status, created_by, created_at)
         VALUES ($1, $2, $3, 'published', $4, $5)`,
        [
          demoAssessmentId,
          DEMO_ASSESSMENT_TITLE,
          'A short, private questionnaire for SMEs. Answer from your own real cases — there is no group consensus to match.',
          fdeId,
          new Date().toISOString(),
        ],
      )
      for (const [index, question] of seedQuestions.entries()) {
        await client.query(
          'INSERT INTO questions (id, assessment_id, type, text, options_json, sort_order) VALUES ($1, $2, $3, $4, $5, $6)',
          [
            crypto.randomUUID(),
            demoAssessmentId,
            question.type,
            question.text,
            JSON.stringify(question.type === 'mcq' ? (question.options ?? []) : []),
            index,
          ],
        )
      }
    } else {
      const existingDemo = await client.query<{ id: string }>(
        'SELECT id FROM assessments WHERE title = $1 ORDER BY created_at ASC LIMIT 1',
        [DEMO_ASSESSMENT_TITLE],
      )
      demoAssessmentId = existingDemo.rows[0]?.id ?? ''
    }
    if (demoAssessmentId) await seedPriorDemoSubmissions(client, demoAssessmentId)
    // Backfill predefined profile fields on demo accounts created before
    // profiles existed, so team sharing / audience matching work locally.
    for (const user of [...seedUsers, ...priorSmeSeeds]) {
      await client.query(
        `UPDATE users SET domain = $2, function_area = $3, region = $4, site = $5
         WHERE email = $1 AND domain IS NULL`,
        [user.email, user.domain, user.functionArea, user.region, user.site],
      )
    }
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

interface VoiceSessionRow {
  id: string
  sme_id: string
  assessment_id: string
  title: string
  provider: string
  model: string
  status: VoiceSession['status']
  current_question_id: string | null
  years_experience: number
  ai_tool_experience: AiToolExperience
  draft_answers_json: string
  rationales_json: string
  transcript_json: string
  day_key: string
  paused_at: string | null
  deleted_at: string | null
  created_at: string
  updated_at: string
  ended_at: string | null
}

function toVoiceSession(row: VoiceSessionRow): VoiceSession {
  return {
    id: row.id,
    smeId: row.sme_id,
    assessmentId: row.assessment_id,
    title: row.title ?? '',
    provider: row.provider,
    model: row.model,
    status: row.status,
    currentQuestionId: row.current_question_id,
    yearsExperience: row.years_experience,
    aiToolExperience: row.ai_tool_experience,
    draftAnswers: JSON.parse(row.draft_answers_json) as Record<string, AnswerValue>,
    rationales: JSON.parse(row.rationales_json) as Record<string, string>,
    transcript: JSON.parse(row.transcript_json) as VoiceTranscriptEntry[],
    dayKey: row.day_key ?? '',
    pausedAt: row.paused_at ?? null,
    deletedAt: row.deleted_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    endedAt: row.ended_at,
  }
}

export async function createVoiceSession(input: {
  smeId: string
  assessmentId: string
  title?: string
  model: string
  firstQuestionId: string | null
  yearsExperience: number
  aiToolExperience: AiToolExperience
  dayKey?: string
  initialAnswers?: Record<string, AnswerValue>
  initialRationales?: Record<string, string>
}): Promise<VoiceSession> {
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  await pool.query(
    `INSERT INTO voice_sessions
       (id, sme_id, assessment_id, title, model, current_question_id, years_experience,
        ai_tool_experience, draft_answers_json, rationales_json, day_key, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
    [
      id,
      input.smeId,
      input.assessmentId,
      input.title ?? '',
      input.model,
      input.firstQuestionId,
      input.yearsExperience,
      input.aiToolExperience,
      JSON.stringify(input.initialAnswers ?? {}),
      JSON.stringify(input.initialRationales ?? {}),
      input.dayKey ?? '',
      now,
      now,
    ],
  )
  const created = await getVoiceSession(id)
  if (!created) throw new Error('Failed to create voice session')
  return created
}

export async function getVoiceSession(id: string): Promise<VoiceSession | undefined> {
  const { rows } = await pool.query<VoiceSessionRow>(
    'SELECT * FROM voice_sessions WHERE id = $1 AND deleted_at IS NULL',
    [id],
  )
  return rows[0] ? toVoiceSession(rows[0]) : undefined
}

interface VoiceSessionSummaryRow extends VoiceSessionRow {
  assessment_title: string
  total_questions: number
}

export async function listVoiceSessionsForUser(smeId: string): Promise<VoiceSessionSummary[]> {
  const { rows } = await pool.query<VoiceSessionSummaryRow>(
    `SELECT vs.*, a.title AS assessment_title,
            (SELECT COUNT(*)::int FROM questions q WHERE q.assessment_id = vs.assessment_id) AS total_questions
     FROM voice_sessions vs
     JOIN assessments a ON a.id = vs.assessment_id
     WHERE vs.sme_id = $1 AND vs.deleted_at IS NULL
     ORDER BY vs.updated_at DESC
     LIMIT 100`,
    [smeId],
  )
  return rows.map((row) => {
    const session = toVoiceSession(row)
    let preview = ''
    for (let index = session.transcript.length - 1; index >= 0; index--) {
      const entry = session.transcript[index]
      if (entry && entry.role !== 'system' && entry.text.trim()) {
        preview = entry.text.trim().replace(/\s+/g, ' ').slice(0, 120)
        break
      }
    }
    return {
      id: session.id,
      assessmentId: session.assessmentId,
      assessmentTitle: row.assessment_title,
      title: session.title.trim() || row.assessment_title,
      status: session.status,
      answeredCount: Object.keys(session.draftAnswers).length,
      totalQuestions: Number(row.total_questions ?? 0),
      dayKey: session.dayKey,
      preview,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    }
  })
}

export async function renameVoiceSession(
  id: string,
  smeId: string,
  title: string,
): Promise<boolean> {
  const result = await pool.query(
    'UPDATE voice_sessions SET title = $1, updated_at = $2 WHERE id = $3 AND sme_id = $4 AND deleted_at IS NULL',
    [title, new Date().toISOString(), id, smeId],
  )
  return (result.rowCount ?? 0) > 0
}

/** Soft-delete: hides the session from SME history and clears its transcript/evidence. */
export async function deleteVoiceSession(id: string, smeId: string): Promise<boolean> {
  const now = new Date().toISOString()
  const result = await pool.query(
    `UPDATE voice_sessions
     SET deleted_at = $1, transcript_json = '[]', updated_at = $1,
         status = CASE WHEN status IN ('active', 'paused') THEN 'ended' ELSE status END,
         ended_at = COALESCE(ended_at, $1)
     WHERE id = $2 AND sme_id = $3 AND deleted_at IS NULL`,
    [now, id, smeId],
  )
  return (result.rowCount ?? 0) > 0
}

export async function hasActiveVoiceSession(smeId: string, assessmentId: string): Promise<boolean> {
  const { rows } = await pool.query(
    "SELECT id FROM voice_sessions WHERE sme_id = $1 AND assessment_id = $2 AND status = 'active'",
    [smeId, assessmentId],
  )
  return rows.length > 0
}

export async function updateVoiceSessionState(
  id: string,
  patch: {
    currentQuestionId: string | null
    draftAnswers: Record<string, AnswerValue>
    rationales: Record<string, string>
    transcript: VoiceTranscriptEntry[]
  },
): Promise<void> {
  await pool.query(
    'UPDATE voice_sessions SET current_question_id = $1, draft_answers_json = $2, rationales_json = $3, transcript_json = $4, updated_at = $5 WHERE id = $6',
    [
      patch.currentQuestionId,
      JSON.stringify(patch.draftAnswers),
      JSON.stringify(patch.rationales),
      JSON.stringify(patch.transcript),
      new Date().toISOString(),
      id,
    ],
  )
}

export async function finishVoiceSession(
  id: string,
  status: 'completed' | 'ended' | 'error',
): Promise<void> {
  const now = new Date().toISOString()
  await pool.query(
    'UPDATE voice_sessions SET status = $1, ended_at = $2, updated_at = $3 WHERE id = $4',
    [status, now, now, id],
  )
}

/** Latest active or paused voice session for this SME + assessment (if any). */
export async function getResumableVoiceSession(
  smeId: string,
  assessmentId: string,
): Promise<VoiceSession | undefined> {
  const { rows } = await pool.query<VoiceSessionRow>(
    `SELECT * FROM voice_sessions
     WHERE sme_id = $1 AND assessment_id = $2 AND status IN ('active', 'paused')
       AND deleted_at IS NULL
     ORDER BY updated_at DESC LIMIT 1`,
    [smeId, assessmentId],
  )
  return rows[0] ? toVoiceSession(rows[0]) : undefined
}

/** Pause keeps the draft session resumable for the rest of the day. */
export async function pauseVoiceSession(id: string): Promise<void> {
  const now = new Date().toISOString()
  await pool.query(
    "UPDATE voice_sessions SET status = 'paused', paused_at = $1, ended_at = NULL, updated_at = $1 WHERE id = $2 AND status IN ('active', 'paused')",
    [now, id],
  )
}

export async function resumeVoiceSession(id: string): Promise<void> {
  const now = new Date().toISOString()
  await pool.query(
    "UPDATE voice_sessions SET status = 'active', paused_at = NULL, ended_at = NULL, updated_at = $1 WHERE id = $2 AND status IN ('active', 'paused')",
    [now, id],
  )
}

interface AssessmentDraftRow {
  assessment_id: string
  sme_id: string
  day_key: string
  current_index: number
  answers_json: string
  rationales_json: string
  years_experience: string
  ai_tool_experience: AiToolExperience
  updated_at: string
}

function toAssessmentDraft(row: AssessmentDraftRow): AssessmentDraft {
  return {
    assessmentId: row.assessment_id,
    smeId: row.sme_id,
    dayKey: row.day_key,
    currentIndex: row.current_index,
    answers: JSON.parse(row.answers_json) as Record<string, string>,
    rationales: JSON.parse(row.rationales_json) as Record<string, string>,
    yearsExperience: row.years_experience,
    aiToolExperience: row.ai_tool_experience,
    updatedAt: row.updated_at,
  }
}

export async function getAssessmentDraft(
  assessmentId: string,
  smeId: string,
): Promise<AssessmentDraft | null> {
  const { rows } = await pool.query<AssessmentDraftRow>(
    'SELECT * FROM assessment_drafts WHERE assessment_id = $1 AND sme_id = $2',
    [assessmentId, smeId],
  )
  return rows[0] ? toAssessmentDraft(rows[0]) : null
}

export async function saveAssessmentDraft(input: {
  assessmentId: string
  smeId: string
  dayKey: string
  currentIndex: number
  answers: Record<string, string>
  rationales: Record<string, string>
  yearsExperience: string
  aiToolExperience: AiToolExperience
}): Promise<void> {
  await pool.query(
    `INSERT INTO assessment_drafts
       (assessment_id, sme_id, day_key, current_index, answers_json, rationales_json,
        years_experience, ai_tool_experience, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (assessment_id, sme_id) DO UPDATE SET
       day_key = EXCLUDED.day_key,
       current_index = EXCLUDED.current_index,
       answers_json = EXCLUDED.answers_json,
       rationales_json = EXCLUDED.rationales_json,
       years_experience = EXCLUDED.years_experience,
       ai_tool_experience = EXCLUDED.ai_tool_experience,
       updated_at = EXCLUDED.updated_at`,
    [
      input.assessmentId,
      input.smeId,
      input.dayKey,
      input.currentIndex,
      JSON.stringify(input.answers),
      JSON.stringify(input.rationales),
      input.yearsExperience,
      input.aiToolExperience,
      new Date().toISOString(),
    ],
  )
}

/** Deletes the typed draft and ends any active/paused voice session for this SME + assessment. */
export async function clearAssessmentProgress(assessmentId: string, smeId: string): Promise<void> {
  const now = new Date().toISOString()
  await Promise.all([
    pool.query('DELETE FROM assessment_drafts WHERE assessment_id = $1 AND sme_id = $2', [
      assessmentId,
      smeId,
    ]),
    pool.query(
      "UPDATE voice_sessions SET status = 'ended', ended_at = $1, updated_at = $1 WHERE assessment_id = $2 AND sme_id = $3 AND status IN ('active', 'paused')",
      [now, assessmentId, smeId],
    ),
  ])
}

interface VoicePerspectiveRow {
  id: string
  assessment_id: string
  question_id: string
  session_id: string
  sme_id: string
  initial_value_json: string
  post_value_json: string | null
  counterpoint: string
  response_summary: string
  stance: PerspectiveStance
  conditions: string | null
  created_at: string
}

function toVoicePerspective(row: VoicePerspectiveRow): VoicePerspective {
  return {
    id: row.id,
    assessmentId: row.assessment_id,
    questionId: row.question_id,
    sessionId: row.session_id,
    smeId: row.sme_id,
    initialValue: JSON.parse(row.initial_value_json) as AnswerValue,
    postValue: row.post_value_json ? (JSON.parse(row.post_value_json) as AnswerValue) : null,
    counterpoint: row.counterpoint,
    responseSummary: row.response_summary,
    stance: row.stance,
    conditions: row.conditions,
    createdAt: row.created_at,
  }
}

export async function countSessionPerspectives(sessionId: string): Promise<number> {
  const { rows } = await pool.query<{ c: string }>(
    'SELECT COUNT(*) AS c FROM voice_perspectives WHERE session_id = $1',
    [sessionId],
  )
  return Number(rows[0]?.c ?? 0)
}

export async function saveVoicePerspective(input: {
  assessmentId: string
  questionId: string
  sessionId: string
  smeId: string
  initialValue: AnswerValue
  postValue: AnswerValue | null
  counterpoint: string
  responseSummary: string
  stance: PerspectiveStance
  conditions: string | null
}): Promise<VoicePerspective> {
  const { rows } = await pool.query<VoicePerspectiveRow>(
    `INSERT INTO voice_perspectives
       (id, assessment_id, question_id, session_id, sme_id, initial_value_json,
        post_value_json, counterpoint, response_summary, stance, conditions, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT (session_id, question_id) DO UPDATE SET
       post_value_json = EXCLUDED.post_value_json,
       counterpoint = EXCLUDED.counterpoint,
       response_summary = EXCLUDED.response_summary,
       stance = EXCLUDED.stance,
       conditions = EXCLUDED.conditions,
       created_at = EXCLUDED.created_at
     RETURNING *`,
    [
      crypto.randomUUID(),
      input.assessmentId,
      input.questionId,
      input.sessionId,
      input.smeId,
      JSON.stringify(input.initialValue),
      input.postValue === null ? null : JSON.stringify(input.postValue),
      input.counterpoint,
      input.responseSummary,
      input.stance,
      input.conditions,
      new Date().toISOString(),
    ],
  )
  if (!rows[0]) throw new Error('Failed to save voice perspective')
  return toVoicePerspective(rows[0])
}

export async function listVoicePerspectives(assessmentId: string): Promise<VoicePerspective[]> {
  const { rows } = await pool.query<VoicePerspectiveRow>(
    'SELECT * FROM voice_perspectives WHERE assessment_id = $1 ORDER BY created_at ASC',
    [assessmentId],
  )
  return rows.map(toVoicePerspective)
}

interface EpicRefreshRow {
  epic_id: string
  interval_hours: number
  last_refreshed_at: string | null
}

function toEpicRefreshSetting(row: EpicRefreshRow): EpicRefreshSetting {
  return {
    epicId: row.epic_id,
    intervalHours: row.interval_hours,
    lastRefreshedAt: row.last_refreshed_at,
  }
}

export async function getEpicRefreshSetting(userId: string): Promise<EpicRefreshSetting | null> {
  const { rows } = await pool.query<EpicRefreshRow>(
    'SELECT epic_id, interval_hours, last_refreshed_at FROM epic_refresh_settings WHERE user_id = $1',
    [userId],
  )
  return rows[0] ? toEpicRefreshSetting(rows[0]) : null
}

export async function saveEpicRefreshSetting(
  userId: string,
  input: { epicId: string; intervalHours: number },
): Promise<EpicRefreshSetting> {
  const now = new Date().toISOString()
  const { rows } = await pool.query<EpicRefreshRow>(
    `INSERT INTO epic_refresh_settings
       (user_id, epic_id, interval_hours, last_refreshed_at, created_at, updated_at)
     VALUES ($1, $2, $3, NULL, $4, $4)
     ON CONFLICT (user_id) DO UPDATE SET
       last_refreshed_at = CASE
         WHEN epic_refresh_settings.epic_id = EXCLUDED.epic_id
         THEN epic_refresh_settings.last_refreshed_at
         ELSE NULL
       END,
       epic_id = EXCLUDED.epic_id,
       interval_hours = EXCLUDED.interval_hours,
       updated_at = EXCLUDED.updated_at
     RETURNING epic_id, interval_hours, last_refreshed_at`,
    [userId, input.epicId, input.intervalHours, now],
  )
  if (!rows[0]) throw new Error('Failed to save Epic refresh setting')
  return toEpicRefreshSetting(rows[0])
}

export async function deleteEpicRefreshSetting(userId: string): Promise<void> {
  await pool.query('DELETE FROM epic_refresh_settings WHERE user_id = $1', [userId])
}

/** Records a successful live fetch of the scheduled Epic; returns the timestamp. */
export async function touchEpicRefresh(userId: string, epicId: string): Promise<string> {
  const now = new Date().toISOString()
  await pool.query(
    'UPDATE epic_refresh_settings SET last_refreshed_at = $1, updated_at = $1 WHERE user_id = $2 AND epic_id = $3',
    [now, userId, epicId],
  )
  return now
}

// ---------- MCP personal keys ----------

function hashMcpKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex')
}

interface McpKeyRow {
  id: string
  user_id: string
  name: string
  key_prefix: string
  key_hash: string
  created_at: string
  last_used_at: string | null
}

function toMcpKeyMetadata(row: McpKeyRow): McpKeyMetadata {
  return {
    id: row.id,
    name: row.name,
    keyPrefix: row.key_prefix,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
  }
}

export async function createMcpKey(
  userId: string,
  name: string,
): Promise<{ key: string; metadata: McpKeyMetadata }> {
  const rawKey = 'esmcp_' + crypto.randomBytes(24).toString('base64url')
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  const prefix = rawKey.slice(0, 12)
  const { rows } = await pool.query<McpKeyRow>(
    `INSERT INTO mcp_keys (id, user_id, name, key_prefix, key_hash, created_at)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [id, userId, name, prefix, hashMcpKey(rawKey), createdAt],
  )
  return { key: rawKey, metadata: toMcpKeyMetadata(rows[0]) }
}

export async function listMcpKeysForUser(userId: string): Promise<McpKeyMetadata[]> {
  const { rows } = await pool.query<McpKeyRow>(
    'SELECT * FROM mcp_keys WHERE user_id = $1 ORDER BY created_at DESC',
    [userId],
  )
  return rows.map(toMcpKeyMetadata)
}

export async function revokeMcpKey(userId: string, keyId: string): Promise<boolean> {
  const result = await pool.query('DELETE FROM mcp_keys WHERE id = $1 AND user_id = $2', [
    keyId,
    userId,
  ])
  return (result.rowCount ?? 0) > 0
}

export async function findUserByMcpKey(rawKey: string): Promise<StoredUser | undefined> {
  const hash = hashMcpKey(rawKey)
  const { rows } = await pool.query<{ user_id: string }>(
    'SELECT user_id FROM mcp_keys WHERE key_hash = $1',
    [hash],
  )
  const userId = rows[0]?.user_id
  if (!userId) return undefined
  await pool.query('UPDATE mcp_keys SET last_used_at = $2 WHERE key_hash = $1', [
    hash,
    new Date().toISOString(),
  ])
  return findUserById(userId)
}

// ---------- AI bias insights storage ----------

export async function getAssessmentAiInsights(
  assessmentId: string,
): Promise<AiBiasInsights | null> {
  const { rows } = await pool.query<{ ai_insights_json: string | null }>(
    'SELECT ai_insights_json FROM assessments WHERE id = $1',
    [assessmentId],
  )
  const raw = rows[0]?.ai_insights_json
  if (!raw) return null
  try {
    return JSON.parse(raw) as AiBiasInsights
  } catch {
    return null
  }
}

export async function setAssessmentAiInsights(
  assessmentId: string,
  insights: AiBiasInsights,
): Promise<void> {
  await pool.query(
    'UPDATE assessments SET ai_insights_json = $2, ai_insights_at = $3 WHERE id = $1',
    [assessmentId, JSON.stringify(insights), insights.generatedAt],
  )
}

// ---------- Full questionnaire edit (checkpointed by caller) ----------

export interface UpdateAssessmentDetailsInput {
  title: string
  description: string
  audience: AudienceRule | null
  questions: CreateQuestionInput[]
}

export async function updateAssessmentDetails(
  id: string,
  input: UpdateAssessmentDetailsInput,
): Promise<Assessment | undefined> {
  await withTransaction(async (client) => {
    await client.query(
      'UPDATE assessments SET title = $2, description = $3, audience_json = $4 WHERE id = $1',
      [id, input.title, input.description, audienceJson(input.audience)],
    )
    await client.query('DELETE FROM questions WHERE assessment_id = $1', [id])
    for (const [index, question] of input.questions.entries()) {
      await client.query(
        'INSERT INTO questions (id, assessment_id, type, text, options_json, audience_json, sort_order) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [
          crypto.randomUUID(),
          id,
          question.type,
          question.text,
          JSON.stringify(question.type === 'mcq' ? (question.options ?? []) : []),
          audienceJson(question.audience),
          index,
        ],
      )
    }
  })
  return getAssessmentById(id)
}

export async function getAssessmentAiOverview(
  assessmentId: string,
): Promise<AiResponseOverview | null> {
  const { rows } = await pool.query<{ ai_overview_json: string | null }>(
    'SELECT ai_overview_json FROM assessments WHERE id = $1',
    [assessmentId],
  )
  const raw = rows[0]?.ai_overview_json
  if (!raw) return null
  try {
    return JSON.parse(raw) as AiResponseOverview
  } catch {
    return null
  }
}

export async function setAssessmentAiOverview(
  assessmentId: string,
  overview: AiResponseOverview,
): Promise<void> {
  await pool.query(
    'UPDATE assessments SET ai_overview_json = $2, ai_overview_at = $3 WHERE id = $1',
    [assessmentId, JSON.stringify(overview), overview.generatedAt],
  )
}

export async function countCompletedVoiceSessions(assessmentId: string): Promise<number> {
  const { rows } = await pool.query<{ c: string }>(
    "SELECT COUNT(DISTINCT sme_id) AS c FROM voice_sessions WHERE assessment_id = $1 AND status IN ('completed', 'ended') AND deleted_at IS NULL",
    [assessmentId],
  )
  return Number(rows[0]?.c ?? 0)
}
