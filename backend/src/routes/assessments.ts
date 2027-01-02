import { Router } from 'express'
import { z } from 'zod'
import { requireAuth, requireRole } from '../auth'
import { generateBiasInsights, generateResponseOverview } from '../ai'
import { HttpError } from '../errors'
import { analyzeAssessment, buildAssessmentSummary, deriveSignalBrief } from '../report'
import {
  PROFILE_DOMAINS,
  PROFILE_FUNCTIONS,
  PROFILE_REGIONS,
  PROFILE_SITES,
  AI_TOOL_LEVELS,
  fdesShareTeam,
  matchesAudience,
} from '../profile'
import {
  archiveAssessment,
  clearAssessmentProgress,
  countCompletedVoiceSessions,
  countSubmissions,
  createAssessment,
  createAssessmentVersion,
  createSubmission,
  findUserById,
  getAssessmentAiInsights,
  getAssessmentAiOverview,
  listArchivedAssessmentsForUser,
  setAssessmentAiInsights,
  setAssessmentAiOverview,
  listAssessmentVersions,
  purgeExpiredArchivedAssessments,
  restoreAssessment,
  restoreAssessmentVersion,
  updateAssessmentAudience,
  updateAssessmentProject,
  updateAssessmentStatus,
  getAssessmentById,
  getProjectById,
  getAssessmentDraft,
  hasSubmission,
  listAssessmentsForUser,
  listSubmissions,
  listVoicePerspectives,
  saveAssessmentDraft,
  toPublicUser,
  visibleQuestionsForSme,
} from '../store'
import type { Assessment, AudienceRule, Project, PublicUser } from '../types'

const audienceSchema = z
  .object({
    domains: z.array(z.enum(PROFILE_DOMAINS)).max(10).optional(),
    functionAreas: z.array(z.enum(PROFILE_FUNCTIONS)).max(11).optional(),
    regions: z.array(z.enum(PROFILE_REGIONS)).max(3).optional(),
    sites: z.array(z.enum(PROFILE_SITES)).max(6).optional(),
    minYears: z.number().int().min(0).max(60).nullable().optional(),
    aiLevels: z.array(z.enum(AI_TOOL_LEVELS)).max(4).optional(),
  })
  .nullable()
  .optional()

const questionSchema = z
  .object({
    type: z.enum(['mcq', 'statement']),
    text: z.string().trim().min(5),
    options: z.array(z.string().trim().min(1)).optional(),
    audience: audienceSchema,
  })
  .superRefine((question, ctx) => {
    if (question.type === 'mcq' && (!question.options || question.options.length < 2)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'MCQ questions need at least 2 options',
        path: ['options'],
      })
    }
  })

const createAssessmentSchema = z.object({
  title: z.string().trim().min(3),
  description: z.string().trim().min(1),
  status: z.enum(['draft', 'published']).default('draft'),
  questions: z.array(questionSchema).min(1).max(20),
  adoStoryId: z.string().trim().max(64).optional(),
  adoStoryTitle: z.string().trim().max(300).optional(),
  adoSource: z.enum(['demo', 'ado']).optional(),
  mdFileName: z.string().trim().max(200).optional(),
  mdTitle: z.string().trim().max(300).optional(),
  projectId: z.string().trim().max(64).optional(),
  audience: audienceSchema,
})

const submitSchema = z.object({
  yearsExperience: z.number().int().min(0).max(60),
  aiToolExperience: z.enum(['none', 'basic', 'regular', 'advanced']),
  answers: z.record(z.string(), z.union([z.string(), z.number()])),
  // Optional free-text "why" per question id; trimmed and empties dropped on submit.
  rationales: z.record(z.string(), z.string().trim().max(1000)).optional().default({}),
})

export const assessmentsRouter = Router()

assessmentsRouter.use(requireAuth)

assessmentsRouter.get('/', async (req, res, next) => {
  try {
    res.json({ assessments: await listAssessmentsForUser(req.user!) })
  } catch (error) {
    next(error)
  }
})

async function creatorOf(assessment: Pick<Assessment, 'createdBy'>): Promise<PublicUser | null> {
  const stored = await findUserById(assessment.createdBy)
  return stored ? toPublicUser(stored) : null
}

/** Team sharing: creator, or an FDE in the same domain + function. */
async function fdeCanAccess(assessment: Assessment, user: PublicUser): Promise<boolean> {
  if (assessment.createdBy === user.id) return true
  const creator = await creatorOf(assessment)
  return creator ? fdesShareTeam(user, creator) : false
}

/**
 * Assessment as the requesting user may see it, or null when they may not
 * see it at all. SMEs lose non-matching questions entirely.
 */
async function visibleAssessment(
  assessment: Assessment,
  user: PublicUser,
): Promise<Assessment | null> {
  if (user.role === 'sme') {
    if (assessment.status !== 'published' || !matchesAudience(user, assessment.audience)) {
      return null
    }
    return { ...assessment, questions: visibleQuestionsForSme(assessment, user) }
  }
  return (await fdeCanAccess(assessment, user)) ? assessment : null
}

assessmentsRouter.get('/archived', requireRole('fde'), async (req, res, next) => {
  try {
    await purgeExpiredArchivedAssessments()
    res.json({ assessments: await listArchivedAssessmentsForUser(req.user!) })
  } catch (error) {
    next(error)
  }
})

async function accessibleProject(projectId: string, user: PublicUser): Promise<Project> {
  const project = await getProjectById(projectId)
  const creator = project ? await creatorOf({ createdBy: project.createdBy }) : null
  const accessible =
    project && (project.createdBy === user.id || (creator ? fdesShareTeam(user, creator) : false))
  if (!accessible || !project) {
    throw new HttpError(400, 'Project not found or not accessible')
  }
  return project
}

assessmentsRouter.get('/:id', async (req, res, next) => {
  try {
    const assessment = await getAssessmentById(req.params.id)
    const visible = assessment ? await visibleAssessment(assessment, req.user!) : null
    if (!visible) {
      throw new HttpError(404, 'Assessment not found')
    }
    res.json({ assessment: visible })
  } catch (error) {
    next(error)
  }
})

assessmentsRouter.post('/', requireRole('fde'), async (req, res, next) => {
  try {
    const input = createAssessmentSchema.parse(req.body)
    let projectName: string | undefined
    if (input.projectId) {
      const project = await getProjectById(input.projectId)
      const creator = project ? await creatorOf({ createdBy: project.createdBy }) : null
      const accessible =
        project &&
        (project.createdBy === req.user!.id ||
          (creator ? fdesShareTeam(req.user!, creator) : false))
      if (!accessible || !project) {
        throw new HttpError(400, 'Project not found or not accessible')
      }
      projectName = project.name
    }
    const assessment = await createAssessment({ ...input, projectName }, req.user!.id)
    res.status(201).json({ assessment })
  } catch (error) {
    next(error)
  }
})

function validateAnswers(assessment: Assessment, answers: Record<string, string | number>): void {
  for (const question of assessment.questions) {
    const value = answers[question.id]
    if (value === undefined || value === '') {
      throw new HttpError(400, 'Missing answer for question: ' + question.text)
    }
    if (question.type === 'mcq' && !question.options.includes(String(value))) {
      throw new HttpError(400, 'Invalid MCQ answer for question: ' + question.text)
    }
    if (question.type === 'statement') {
      const numeric = Number(value)
      if (!Number.isInteger(numeric) || numeric < 1 || numeric > 5) {
        throw new HttpError(
          400,
          'Statement answers must be a whole number from 1 to 5: ' + question.text,
        )
      }
    }
  }
}

assessmentsRouter.post('/:id/submit', requireRole('sme'), async (req, res, next) => {
  try {
    const input = submitSchema.parse(req.body)
    const raw = await getAssessmentById(req.params.id)
    const assessment = raw ? await visibleAssessment(raw, req.user!) : null
    if (!assessment) {
      throw new HttpError(404, 'Published assessment not found')
    }
    if (await hasSubmission(assessment.id, req.user!.id)) {
      throw new HttpError(409, 'You have already submitted this questionnaire')
    }
    validateAnswers(assessment, input.answers)
    const questionIds = new Set(assessment.questions.map((question) => question.id))
    const rationales: Record<string, string> = {}
    for (const [questionId, text] of Object.entries(input.rationales)) {
      if (!questionIds.has(questionId)) {
        throw new HttpError(400, 'Rationale given for an unknown question')
      }
      const trimmed = text.trim()
      if (trimmed) rationales[questionId] = trimmed
    }
    const submission = await createSubmission({
      assessmentId: assessment.id,
      smeId: req.user!.id,
      yearsExperience: input.yearsExperience,
      aiToolExperience: input.aiToolExperience,
      domain: req.user!.domain,
      functionArea: req.user!.functionArea,
      region: req.user!.region,
      site: req.user!.site,
      answers: input.answers,
      rationales,
    })
    await clearAssessmentProgress(assessment.id, req.user!.id)
    res.status(201).json({ submission })
  } catch (error) {
    next(error)
  }
})

const dayKeySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)

const draftBodySchema = z.object({
  dayKey: dayKeySchema,
  currentIndex: z.number().int().min(0).max(200),
  answers: z.record(z.string(), z.string()).default({}),
  rationales: z.record(z.string(), z.string().max(1000)).default({}),
  yearsExperience: z.string().trim().max(10).default(''),
  aiToolExperience: z.enum(['none', 'basic', 'regular', 'advanced']).default('basic'),
})

// Same-day typed draft. A draft from a previous local calendar day is expired
// and discarded so the SME starts fresh on the latest question set.
assessmentsRouter.get('/:id/draft', requireRole('sme'), async (req, res, next) => {
  try {
    const parsedDay = dayKeySchema.safeParse(req.query.dayKey)
    if (!parsedDay.success) {
      throw new HttpError(400, 'dayKey query (YYYY-MM-DD) is required')
    }
    const raw = await getAssessmentById(req.params.id)
    const assessment = raw ? await visibleAssessment(raw, req.user!) : null
    if (!assessment) {
      throw new HttpError(404, 'Published assessment not found')
    }
    const draft = await getAssessmentDraft(assessment.id, req.user!.id)
    if (!draft) {
      res.json({ draft: null, expired: false })
      return
    }
    if (draft.dayKey !== parsedDay.data) {
      await clearAssessmentProgress(assessment.id, req.user!.id)
      res.json({ draft: null, expired: true })
      return
    }
    const questionIds = new Set(assessment.questions.map((question) => question.id))
    const answers: Record<string, string> = {}
    const rationales: Record<string, string> = {}
    for (const [questionId, value] of Object.entries(draft.answers)) {
      if (questionIds.has(questionId)) answers[questionId] = value
    }
    for (const [questionId, value] of Object.entries(draft.rationales)) {
      if (questionIds.has(questionId)) rationales[questionId] = value
    }
    res.json({
      draft: {
        currentIndex: Math.min(
          Math.max(0, draft.currentIndex),
          Math.max(0, assessment.questions.length - 1),
        ),
        answers,
        rationales,
        yearsExperience: draft.yearsExperience,
        aiToolExperience: draft.aiToolExperience,
        updatedAt: draft.updatedAt,
      },
      expired: false,
    })
  } catch (error) {
    next(error)
  }
})

assessmentsRouter.put('/:id/draft', requireRole('sme'), async (req, res, next) => {
  try {
    const input = draftBodySchema.parse(req.body)
    const raw = await getAssessmentById(req.params.id)
    const assessment = raw ? await visibleAssessment(raw, req.user!) : null
    if (!assessment) {
      throw new HttpError(404, 'Published assessment not found')
    }
    if (await hasSubmission(assessment.id, req.user!.id)) {
      await clearAssessmentProgress(assessment.id, req.user!.id)
      throw new HttpError(409, 'You have already submitted this questionnaire')
    }
    const questionIds = new Set(assessment.questions.map((question) => question.id))
    const answers: Record<string, string> = {}
    const rationales: Record<string, string> = {}
    for (const [questionId, value] of Object.entries(input.answers)) {
      if (questionIds.has(questionId)) answers[questionId] = value
    }
    for (const [questionId, value] of Object.entries(input.rationales)) {
      if (questionIds.has(questionId) && value.trim()) rationales[questionId] = value
    }
    await saveAssessmentDraft({
      assessmentId: assessment.id,
      smeId: req.user!.id,
      dayKey: input.dayKey,
      currentIndex: Math.min(input.currentIndex, Math.max(0, assessment.questions.length - 1)),
      answers,
      rationales,
      yearsExperience: input.yearsExperience,
      aiToolExperience: input.aiToolExperience,
    })
    res.json({ ok: true })
  } catch (error) {
    next(error)
  }
})

// Start over: clears the typed draft and discards active/paused voice progress.
assessmentsRouter.delete('/:id/draft', requireRole('sme'), async (req, res, next) => {
  try {
    await clearAssessmentProgress(req.params.id, req.user!.id)
    res.json({ ok: true })
  } catch (error) {
    next(error)
  }
})

assessmentsRouter.get('/:id/summary', requireRole('fde'), async (req, res, next) => {
  try {
    const assessment = await getAssessmentById(req.params.id)
    if (!assessment || !(await fdeCanAccess(assessment, req.user!))) {
      throw new HttpError(404, 'Assessment not found')
    }
    const submissions = await listSubmissions(assessment.id)
    const perspectives = await listVoicePerspectives(assessment.id)
    const perspectivesByQuestion = new Map<string, typeof perspectives>()
    for (const perspective of perspectives) {
      const list = perspectivesByQuestion.get(perspective.questionId) ?? []
      list.push(perspective)
      perspectivesByQuestion.set(perspective.questionId, list)
    }
    const summary = await buildAssessmentSummary(assessment)
    const brief = deriveSignalBrief(summary)
    const biasAnalysis = analyzeAssessment(summary, submissions)
    res.json({
      ...summary,
      questions: summary.questions.map((item) => ({
        ...item,
        // Anonymous post-debate notes from voice interviews; never expose sme/session ids.
        perspectives: (perspectivesByQuestion.get(item.question.id) ?? []).map((perspective) => ({
          counterpoint: perspective.counterpoint,
          responseSummary: perspective.responseSummary,
          stance: perspective.stance,
          conditions: perspective.conditions,
          initialValue: perspective.initialValue,
          postValue: perspective.postValue,
          createdAt: perspective.createdAt,
        })),
      })),
      voiceSessionsCount: await countCompletedVoiceSessions(assessment.id),
      signalBrief: brief,
      aiInsights: await getAssessmentAiInsights(assessment.id),
      aiOverview: await getAssessmentAiOverview(assessment.id),
      biasAnalysis,
    })
  } catch (error) {
    next(error)
  }
})

const moveProjectSchema = z.object({ projectId: z.string().trim().min(1).max(64) })
const audiencePatchSchema = z.object({ audience: audienceSchema })
const statusPatchSchema = z.object({ status: z.enum(['draft', 'published']) })
const checkpointSchema = z.object({ label: z.string().trim().min(1).max(120).optional() })

assessmentsRouter.patch('/:id/project', requireRole('fde'), async (req, res, next) => {
  try {
    const { projectId } = moveProjectSchema.parse(req.body)
    const assessment = await getAssessmentById(req.params.id)
    if (!assessment || !(await fdeCanAccess(assessment, req.user!))) {
      throw new HttpError(404, 'Assessment not found')
    }
    if ((await countSubmissions(assessment.id)) > 0) {
      throw new HttpError(
        409,
        'This questionnaire already has SME responses and cannot be moved to another project. Archive it and recreate in the correct project instead.',
      )
    }
    const project = await accessibleProject(projectId, req.user!)
    await createAssessmentVersion(assessment.id, 'Before project change', req.user!.id)
    await updateAssessmentProject(assessment.id, project.id, project.name)
    res.json({ assessment: await getAssessmentById(assessment.id) })
  } catch (error) {
    next(error)
  }
})

assessmentsRouter.patch('/:id/audience', requireRole('fde'), async (req, res, next) => {
  try {
    const input = audiencePatchSchema.parse(req.body)
    const assessment = await getAssessmentById(req.params.id)
    if (!assessment || !(await fdeCanAccess(assessment, req.user!))) {
      throw new HttpError(404, 'Assessment not found')
    }
    await createAssessmentVersion(assessment.id, 'Before audience change', req.user!.id)
    await updateAssessmentAudience(assessment.id, (input.audience ?? null) as AudienceRule | null)
    res.json({ assessment: await getAssessmentById(assessment.id) })
  } catch (error) {
    next(error)
  }
})

assessmentsRouter.patch('/:id/status', requireRole('fde'), async (req, res, next) => {
  try {
    const { status } = statusPatchSchema.parse(req.body)
    const assessment = await getAssessmentById(req.params.id)
    if (!assessment || !(await fdeCanAccess(assessment, req.user!))) {
      throw new HttpError(404, 'Assessment not found')
    }
    if (assessment.status !== status) {
      await createAssessmentVersion(assessment.id, 'Before status change', req.user!.id)
      await updateAssessmentStatus(assessment.id, status)
    }
    res.json({ assessment: await getAssessmentById(assessment.id) })
  } catch (error) {
    next(error)
  }
})

assessmentsRouter.delete('/:id', requireRole('fde'), async (req, res, next) => {
  try {
    const assessment = await getAssessmentById(req.params.id)
    if (!assessment || !(await fdeCanAccess(assessment, req.user!))) {
      throw new HttpError(404, 'Assessment not found')
    }
    await createAssessmentVersion(assessment.id, 'Before archive', req.user!.id)
    await archiveAssessment(assessment.id)
    res.json({ ok: true, retentionDays: 30 })
  } catch (error) {
    next(error)
  }
})

assessmentsRouter.post('/:id/restore', requireRole('fde'), async (req, res, next) => {
  try {
    const assessment = await getAssessmentById(req.params.id)
    if (!assessment || !(await fdeCanAccess(assessment, req.user!))) {
      throw new HttpError(404, 'Assessment not found')
    }
    await restoreAssessment(assessment.id)
    await createAssessmentVersion(assessment.id, 'Restored from archive', req.user!.id)
    res.json({ assessment: await getAssessmentById(assessment.id) })
  } catch (error) {
    next(error)
  }
})

assessmentsRouter.get('/:id/versions', requireRole('fde'), async (req, res, next) => {
  try {
    const assessment = await getAssessmentById(req.params.id)
    if (!assessment || !(await fdeCanAccess(assessment, req.user!))) {
      throw new HttpError(404, 'Assessment not found')
    }
    res.json({ versions: await listAssessmentVersions(assessment.id) })
  } catch (error) {
    next(error)
  }
})

assessmentsRouter.post('/:id/versions', requireRole('fde'), async (req, res, next) => {
  try {
    const input = checkpointSchema.parse(req.body ?? {})
    const assessment = await getAssessmentById(req.params.id)
    if (!assessment || !(await fdeCanAccess(assessment, req.user!))) {
      throw new HttpError(404, 'Assessment not found')
    }
    const version = await createAssessmentVersion(
      assessment.id,
      input.label ?? 'Manual checkpoint',
      req.user!.id,
    )
    res.status(201).json({ version })
  } catch (error) {
    next(error)
  }
})

assessmentsRouter.post(
  '/:id/versions/:versionId/restore',
  requireRole('fde'),
  async (req, res, next) => {
    try {
      const assessment = await getAssessmentById(req.params.id)
      if (!assessment || !(await fdeCanAccess(assessment, req.user!))) {
        throw new HttpError(404, 'Assessment not found')
      }
      const submissions = await countSubmissions(assessment.id)
      await createAssessmentVersion(assessment.id, 'Before version restore', req.user!.id)
      const restored = await restoreAssessmentVersion(assessment.id, req.params.versionId, {
        allowProjectMove: submissions === 0,
      })
      if (!restored) throw new HttpError(404, 'Version not found')
      res.json({ assessment: restored })
    } catch (error) {
      next(error)
    }
  },
)

assessmentsRouter.post('/:id/ai-insights', requireRole('fde'), async (req, res, next) => {
  try {
    const assessment = await getAssessmentById(req.params.id)
    if (!assessment || !(await fdeCanAccess(assessment, req.user!))) {
      throw new HttpError(404, 'Assessment not found')
    }
    const summary = await buildAssessmentSummary(assessment)
    const brief = deriveSignalBrief(summary)
    const generated = await generateBiasInsights(summary, brief)
    const insights = { ...generated, generatedAt: new Date().toISOString() }
    await setAssessmentAiInsights(assessment.id, insights)
    res.json({ aiInsights: insights })
  } catch (error) {
    next(error)
  }
})

assessmentsRouter.post('/:id/ai-overview', requireRole('fde'), async (req, res, next) => {
  try {
    const assessment = await getAssessmentById(req.params.id)
    if (!assessment || !(await fdeCanAccess(assessment, req.user!))) {
      throw new HttpError(404, 'Assessment not found')
    }
    const submissions = await listSubmissions(assessment.id)
    const summary = await buildAssessmentSummary(assessment)
    const brief = deriveSignalBrief(summary)
    const biasAnalysis = analyzeAssessment(summary, submissions)
    const generated = await generateResponseOverview(summary, brief, biasAnalysis)
    const overview = {
      ...generated,
      generatedAt: new Date().toISOString(),
      submissionCount: submissions.length,
    }
    await setAssessmentAiOverview(assessment.id, overview)
    res.json({ aiOverview: overview })
  } catch (error) {
    next(error)
  }
})
