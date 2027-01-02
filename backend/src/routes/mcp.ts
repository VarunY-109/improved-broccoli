/* eslint-disable @typescript-eslint/no-explicit-any */
import { Router } from 'express'
import type { NextFunction, Request, Response } from 'express'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'
import { getStoryDesign } from '../ado/client'
import { generateBiasInsights, generateQuestionnaireDraft, generateResponseOverview } from '../ai'
import { HttpError } from '../errors'
import { fdesShareTeam, matchesAudience } from '../profile'
import { analyzeAssessment, buildAssessmentSummary, deriveSignalBrief } from '../report'
import { checkQuestionnaireQuality } from '../questionQuality'
import {
  AI_TOOL_LEVELS,
  PROFILE_DOMAINS,
  PROFILE_FUNCTIONS,
  PROFILE_REGIONS,
  PROFILE_SITES,
} from '../profile'
import {
  archiveAssessment,
  countSubmissions,
  createAssessment,
  createAssessmentVersion,
  findUserByMcpKey,
  findUserById,
  getAssessmentAiInsights,
  getAssessmentAiOverview,
  getAssessmentById,
  getProjectById,
  listAssessmentVersions,
  listAssessmentsForUser,
  listProjectFiles,
  listProjectsForUser,
  listSubmissions,
  restoreAssessment,
  restoreAssessmentVersion,
  setAssessmentAiInsights,
  setAssessmentAiOverview,
  toPublicUser,
  updateAssessmentDetails,
  updateAssessmentProject,
  updateAssessmentStatus,
  visibleQuestionsForSme,
} from '../store'
import type { Assessment, AudienceRule, PublicUser } from '../types'

export const mcpRouter = Router()

async function requireMcpKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.header('Authorization')
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing MCP key. Send Authorization: Bearer <mcp_key>.' })
      return
    }
    const rawKey = header.slice('Bearer '.length).trim()
    const stored = await findUserByMcpKey(rawKey)
    if (!stored) {
      res.status(401).json({ error: 'Invalid or revoked MCP key.' })
      return
    }
    req.user = toPublicUser(stored)
    next()
  } catch {
    res.status(401).json({ error: 'Invalid MCP key.' })
  }
}

function jsonResult(value: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] }
}

function errorResult(message: string) {
  return { isError: true, content: [{ type: 'text' as const, text: message }] }
}

const audienceSchema = z
  .object({
    domains: z.array(z.enum(PROFILE_DOMAINS)).optional(),
    functionAreas: z.array(z.enum(PROFILE_FUNCTIONS)).optional(),
    regions: z.array(z.enum(PROFILE_REGIONS)).optional(),
    sites: z.array(z.enum(PROFILE_SITES)).optional(),
    minYears: z.number().int().min(0).max(60).nullable().optional(),
    aiLevels: z.array(z.enum(AI_TOOL_LEVELS)).optional(),
  })
  .nullable()
  .optional()

interface QuestionInput {
  type: 'mcq' | 'statement'
  text: string
  options?: string[]
  audience?: AudienceRule | null
}

const questionInputSchema = z
  .object({
    type: z.enum(['mcq', 'statement']),
    text: z.string().trim().min(5),
    options: z.array(z.string().trim().min(1)).optional(),
    audience: audienceSchema,
  })
  .superRefine((question, ctx) => {
    if (question.type === 'mcq' && (!question.options || question.options.length < 2)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'MCQ needs at least 2 options' })
    }
  })

async function creatorOf(assessment: Pick<Assessment, 'createdBy'>): Promise<PublicUser | null> {
  const stored = await findUserById(assessment.createdBy)
  return stored ? toPublicUser(stored) : null
}

async function fdeCanAccess(assessment: Assessment, user: PublicUser): Promise<boolean> {
  if (assessment.createdBy === user.id) return true
  const creator = await creatorOf(assessment)
  return creator ? fdesShareTeam(user, creator) : false
}

async function accessibleProject(projectId: string, user: PublicUser) {
  const project = await getProjectById(projectId)
  if (!project) throw new HttpError(400, 'Project not found')
  const creatorStored = await findUserById(project.createdBy)
  const creator = creatorStored ? toPublicUser(creatorStored) : null
  const accessible =
    project.createdBy === user.id || (creator ? fdesShareTeam(user, creator) : false)
  if (!accessible) throw new HttpError(400, 'Project not found or not accessible')
  return project
}

function buildStoryContext(design: Awaited<ReturnType<typeof getStoryDesign>>): string {
  if (!design) return ''
  const lines: string[] = [
    'ADO source: ' + design.source,
    'Epic: ' + (design.epicTitle ?? '(none)'),
    'Feature: ' + (design.featureTitle ?? '(none)'),
    'User story: ' + design.title,
    '',
    'Description:',
    design.descriptionText.slice(0, 8000),
    '',
    'Acceptance criteria:',
    design.acceptanceCriteriaText.slice(0, 4000),
    '',
    'Discussion comments:',
    ...design.comments.map((comment) => '- ' + comment.author + ': ' + comment.text.slice(0, 1200)),
    '',
    'Attached file contents (extracted text):',
  ]
  for (const attachment of design.attachments) {
    lines.push('', '--- File: ' + attachment.fileName + ' ---')
    lines.push(attachment.extractedText || attachment.note || '(no readable text)')
  }
  return lines.join('\n').slice(0, 60000)
}

async function getVisibleAssessmentForUser(
  id: string,
  user: PublicUser,
): Promise<Assessment | null> {
  const assessment = await getAssessmentById(id)
  if (!assessment) return null
  if (user.role === 'sme') {
    if (assessment.status !== 'published' || !matchesAudience(user, assessment.audience)) {
      return null
    }
    return { ...assessment, questions: visibleQuestionsForSme(assessment, user) }
  }
  return (await fdeCanAccess(assessment, user)) ? assessment : null
}

function buildServerForUser(user: PublicUser): McpServer {
  const server = new McpServer({ name: 'expertsignal', version: '1.0.0' })
  // Typed loosely on purpose: the SDK's generic overload inference is very heavy for tsc.
  type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean }
  const tool = (
    name: string,
    config: { title: string; description: string; inputSchema: Record<string, unknown> },
    handler: (args: any) => Promise<ToolResult>,
  ) => {
    const register = (
      server as unknown as {
        registerTool: (n: string, c: unknown, h: (args: any) => Promise<ToolResult>) => void
      }
    ).registerTool.bind(server)
    register(name, config, handler)
  }

  // ---------- Tools available to both roles ----------
  tool(
    'list_questionnaires',
    {
      title: 'List questionnaires',
      description:
        'List questionnaires visible to the authenticated user (FDE: own/team, optional projectId filter; SME: published questionnaires matching their profile).',
      inputSchema: {
        projectId: z.string().optional().describe('Filter by project id (FDE only)'),
      },
    },
    async ({ projectId }) => {
      const assessments = await listAssessmentsForUser(user)
      const filtered =
        user.role === 'fde' && projectId
          ? assessments.filter((item) => item.projectId === projectId)
          : assessments
      return jsonResult({
        role: user.role,
        assessments: filtered.map((item) => ({
          id: item.id,
          title: item.title,
          description: item.description,
          status: item.status,
          projectId: item.projectId,
          projectName: item.projectName,
          questionCount: item.questionCount,
          submissionCount: item.submissionCount,
          submittedByMe: item.submittedByMe,
          audience: item.audience,
          createdAt: item.createdAt,
        })),
      })
    },
  )

  tool(
    'get_questionnaire',
    {
      title: 'Get questionnaire details',
      description:
        'Get one questionnaire with its questions. FDE sees full team-accessible questionnaires; SME sees only published matching questionnaires with their visible questions.',
      inputSchema: { id: z.string().describe('Questionnaire id') },
    },
    async ({ id }) => {
      const assessment = await getVisibleAssessmentForUser(id, user)
      if (!assessment) return errorResult('Questionnaire not found or not accessible.')
      const submittedByMe =
        user.role === 'sme' ? await (await import('../store')).hasSubmission(id, user.id) : false
      return jsonResult({ assessment, submittedByMe })
    },
  )

  if (user.role !== 'fde') {
    return server
  }

  // ---------- FDE: Import context (read-only) ----------
  tool(
    'list_projects',
    {
      title: 'List projects and imported context',
      description:
        'List accessible projects with their imported context: saved ADO Epic id and uploaded additional files (names/titles/sizes). Project creation and imports happen in the UI.',
      inputSchema: {},
    },
    async () => {
      const projects = await listProjectsForUser(user)
      const result = []
      for (const project of projects) {
        const files = await listProjectFiles(project.id)
        result.push({
          id: project.id,
          name: project.name,
          description: project.description,
          adoEpicId: project.adoEpicId,
          additionalFiles: files.map((file) => ({
            id: file.id,
            fileName: file.fileName,
            title: file.title,
            chars: file.content.length,
            createdAt: file.createdAt,
          })),
        })
      }
      return jsonResult({ projects: result })
    },
  )

  // ---------- FDE: Create ----------
  tool(
    'generate_questionnaire_draft',
    {
      title: 'Generate questionnaire draft with AI',
      description:
        'Generate a draft questionnaire (title, description, questions) using the same AI generator as Create. Provide title+context, or storyId for an ADO story, or projectId to use the project saved additional files as context. Nothing is saved — review and pass the result to create_questionnaire.',
      inputSchema: {
        title: z.string().optional().describe('Process title (required unless storyId is given)'),
        context: z.string().optional().describe('Context paragraph(s) for generation'),
        storyId: z.string().optional().describe('ADO user story id to generate from'),
        projectId: z
          .string()
          .optional()
          .describe('Use this project saved additional files as context'),
      },
    },
    async ({ title, context, storyId, projectId }) => {
      try {
        if (storyId) {
          const design = await getStoryDesign(storyId)
          if (!design) return errorResult('ADO user story not found.')
          const result = await generateQuestionnaireDraft(design.title, buildStoryContext(design))
          return jsonResult({
            ...result,
            story: { id: design.id, title: design.title, source: design.source },
          })
        }
        let processTitle = title?.trim() ?? ''
        let processContext = context?.trim() ?? ''
        if (projectId) {
          const project = await accessibleProject(projectId, user)
          const files = await listProjectFiles(project.id)
          if (files.length > 0) {
            const combined = files
              .map((file) => '# ' + file.fileName + '\n\n' + file.content)
              .join('\n\n---\n\n')
            processContext = [processContext, combined].filter(Boolean).join('\n\n').slice(0, 60000)
            if (!processTitle) processTitle = files[0].title || project.name
          }
        }
        if (processTitle.length < 3 || processContext.length < 20) {
          return errorResult(
            'Provide a title (3+ chars) and context (20+ chars), or storyId/projectId.',
          )
        }
        const result = await generateQuestionnaireDraft(processTitle, processContext)
        return jsonResult(result)
      } catch (error) {
        return errorResult(error instanceof Error ? error.message : 'Draft generation failed')
      }
    },
  )

  tool(
    'create_questionnaire',
    {
      title: 'Create questionnaire',
      description:
        'Create a questionnaire inside a project (same validation, audience rules and checkpoints as the Create tab). Creates a DRAFT by default; publishing requires confirmPublish: true.',
      inputSchema: {
        projectId: z.string().describe('Project id to create the questionnaire in'),
        title: z.string().describe('Questionnaire title (3+ chars)'),
        description: z.string().describe('Description SMEs see first'),
        questions: z.array(questionInputSchema).min(1).max(20),
        audience: audienceSchema.describe(
          'Whole-questionnaire audience rule (AND across dimensions)',
        ),
        status: z.enum(['draft', 'published']).optional().describe('Defaults to draft'),
        confirmPublish: z
          .boolean()
          .optional()
          .describe('Must be true to create as published (pre-publish review equivalent)'),
      },
    },
    async ({ projectId, title, description, questions, audience, status, confirmPublish }) => {
      try {
        const project = await accessibleProject(projectId, user)
        const desiredStatus = status ?? 'draft'
        if (desiredStatus === 'published' && confirmPublish !== true) {
          return errorResult(
            'Publishing requires confirmPublish: true after reviewing the project, audience and questions. Re-run with status "draft" or set confirmPublish: true.',
          )
        }
        const assessment = await createAssessment(
          {
            title,
            description,
            status: desiredStatus,
            questions: (questions as QuestionInput[]).map((question) => ({
              type: question.type,
              text: question.text,
              options: question.options,
              audience: (question.audience ?? null) as AudienceRule | null,
            })),
            audience: (audience ?? null) as AudienceRule | null,
            projectId: project.id,
            projectName: project.name,
          },
          user.id,
        )
        return jsonResult({ assessment })
      } catch (error) {
        return errorResult(
          error instanceof Error ? error.message : 'Could not create questionnaire',
        )
      }
    },
  )

  tool(
    'update_questionnaire',
    {
      title: 'Update questionnaire',
      description:
        'Update an existing questionnaire (title, description, questions, audience, status). Saves a version checkpoint first. Publishing requires confirmPublish: true.',
      inputSchema: {
        id: z.string().describe('Questionnaire id'),
        title: z.string().optional(),
        description: z.string().optional(),
        questions: z.array(questionInputSchema).min(1).max(20).optional(),
        audience: audienceSchema,
        status: z.enum(['draft', 'published']).optional(),
        confirmPublish: z.boolean().optional(),
      },
    },
    async ({ id, title, description, questions, audience, status, confirmPublish }) => {
      try {
        const assessment = await getAssessmentById(id)
        if (!assessment || !(await fdeCanAccess(assessment, user))) {
          return errorResult('Questionnaire not found or not accessible.')
        }
        if (
          status === 'published' &&
          assessment.status !== 'published' &&
          confirmPublish !== true
        ) {
          return errorResult('Publishing requires confirmPublish: true after review.')
        }
        await createAssessmentVersion(assessment.id, 'Before update', user.id)
        const nextTitle = title ?? assessment.title
        const nextDescription = description ?? assessment.description
        const nextAudience =
          audience !== undefined ? ((audience ?? null) as AudienceRule | null) : assessment.audience
        const nextQuestions =
          questions !== undefined
            ? (questions as QuestionInput[]).map((question) => ({
                type: question.type,
                text: question.text,
                options: question.options,
                audience: (question.audience ?? null) as AudienceRule | null,
              }))
            : assessment.questions.map((question) => ({
                type: question.type,
                text: question.text,
                options: question.options,
                audience: question.audience,
              }))
        const updated = await updateAssessmentDetails(assessment.id, {
          title: nextTitle,
          description: nextDescription,
          audience: nextAudience,
          questions: nextQuestions,
        })
        if (status && status !== assessment.status) {
          await updateAssessmentStatus(assessment.id, status)
        }
        void updated
        return jsonResult({ assessment: await getAssessmentById(assessment.id) })
      } catch (error) {
        return errorResult(
          error instanceof Error ? error.message : 'Could not update questionnaire',
        )
      }
    },
  )

  // ---------- FDE: rollback / checkpoints ----------
  tool(
    'check_question_quality',
    {
      title: 'Check question wording quality',
      description:
        'Deterministic wording check for draft questions: double-barrelled, leading, vague frequency, absolute language, long or agree/disagree statements.',
      inputSchema: {
        questions: z
          .array(z.object({ type: z.enum(['mcq', 'statement']), text: z.string() }))
          .min(1),
      },
    },
    async ({ questions }) => jsonResult(checkQuestionnaireQuality(questions)),
  )

  tool(
    'list_questionnaire_versions',
    {
      title: 'List questionnaire versions',
      description: 'List version checkpoints for a questionnaire (newest first).',
      inputSchema: { id: z.string() },
    },
    async ({ id }) => {
      const assessment = await getAssessmentById(id)
      if (!assessment || !(await fdeCanAccess(assessment, user))) {
        return errorResult('Questionnaire not found or not accessible.')
      }
      return jsonResult({ versions: await listAssessmentVersions(id) })
    },
  )

  tool(
    'create_checkpoint',
    {
      title: 'Create checkpoint',
      description: 'Save a manual version checkpoint of a questionnaire.',
      inputSchema: { id: z.string(), label: z.string().optional() },
    },
    async ({ id, label }) => {
      const assessment = await getAssessmentById(id)
      if (!assessment || !(await fdeCanAccess(assessment, user))) {
        return errorResult('Questionnaire not found or not accessible.')
      }
      const version = await createAssessmentVersion(id, label ?? 'Manual checkpoint', user.id)
      return jsonResult({ version })
    },
  )

  tool(
    'restore_questionnaire_version',
    {
      title: 'Restore questionnaire version',
      description:
        'Restore a questionnaire to a previous version checkpoint. Project is only reverted when there are zero SME responses; otherwise the current project is kept.',
      inputSchema: {
        id: z.string(),
        versionId: z.string().optional(),
        versionNumber: z.number().int().optional(),
      },
    },
    async ({ id, versionId, versionNumber }) => {
      try {
        const assessment = await getAssessmentById(id)
        if (!assessment || !(await fdeCanAccess(assessment, user))) {
          return errorResult('Questionnaire not found or not accessible.')
        }
        const versions = await listAssessmentVersions(id)
        const target = versionId
          ? versions.find((version) => version.id === versionId)
          : versionNumber
            ? versions.find((version) => version.versionNumber === versionNumber)
            : undefined
        if (!target) return errorResult('Version not found.')
        const submissions = await countSubmissions(id)
        await createAssessmentVersion(id, 'Before version restore', user.id)
        const restored = await restoreAssessmentVersion(id, target.id, {
          allowProjectMove: submissions === 0,
        })
        return jsonResult({ restoredFrom: target.versionNumber, assessment: restored })
      } catch (error) {
        return errorResult(error instanceof Error ? error.message : 'Could not restore version')
      }
    },
  )

  tool(
    'move_questionnaire_project',
    {
      title: 'Move questionnaire to another project',
      description:
        'Move a questionnaire to another accessible project. Allowed only with zero SME responses.',
      inputSchema: { id: z.string(), projectId: z.string() },
    },
    async ({ id, projectId }) => {
      try {
        const assessment = await getAssessmentById(id)
        if (!assessment || !(await fdeCanAccess(assessment, user))) {
          return errorResult('Questionnaire not found or not accessible.')
        }
        if ((await countSubmissions(id)) > 0) {
          return errorResult(
            'This questionnaire already has SME responses and cannot be moved. Archive and recreate instead.',
          )
        }
        const project = await accessibleProject(projectId, user)
        await createAssessmentVersion(id, 'Before project change', user.id)
        await updateAssessmentProject(id, project.id, project.name)
        return jsonResult({ assessment: await getAssessmentById(id) })
      } catch (error) {
        return errorResult(error instanceof Error ? error.message : 'Could not move project')
      }
    },
  )

  tool(
    'archive_questionnaire',
    {
      title: 'Archive questionnaire',
      description: 'Soft-delete (archive) a questionnaire. Restorable for 30 days.',
      inputSchema: { id: z.string() },
    },
    async ({ id }) => {
      const assessment = await getAssessmentById(id)
      if (!assessment || !(await fdeCanAccess(assessment, user))) {
        return errorResult('Questionnaire not found or not accessible.')
      }
      await createAssessmentVersion(id, 'Before archive', user.id)
      await archiveAssessment(id)
      return jsonResult({ ok: true, retentionDays: 30 })
    },
  )

  tool(
    'restore_archived_questionnaire',
    {
      title: 'Restore archived questionnaire',
      description: 'Restore a soft-deleted questionnaire from the archive.',
      inputSchema: { id: z.string() },
    },
    async ({ id }) => {
      const assessment = await getAssessmentById(id)
      if (!assessment || !(await fdeCanAccess(assessment, user))) {
        return errorResult('Questionnaire not found or not accessible.')
      }
      await restoreAssessment(id)
      await createAssessmentVersion(id, 'Restored from archive', user.id)
      return jsonResult({ assessment: await getAssessmentById(id) })
    },
  )

  // ---------- FDE: Questionnaires dashboard ----------
  tool(
    'get_questionnaire_summary',
    {
      title: 'Get questionnaire summary and Signal Brief',
      description:
        'Full response summary for a questionnaire: per-question distributions, segments by experience/AI/domain/function/region, rationales, voice perspectives, deterministic Signal Brief (verdicts, gaps, probes) and stored AI bias insights if any.',
      inputSchema: { id: z.string() },
    },
    async ({ id }) => {
      try {
        const assessment = await getAssessmentById(id)
        if (!assessment || !(await fdeCanAccess(assessment, user))) {
          return errorResult('Questionnaire not found or not accessible.')
        }
        const summary = await buildAssessmentSummary(assessment)
        const signalBrief = deriveSignalBrief(summary)
        const aiInsights = await getAssessmentAiInsights(id)
        const aiOverview = await getAssessmentAiOverview(id)
        const submissions = await listSubmissions(id)
        const biasAnalysis = analyzeAssessment(summary, submissions)
        return jsonResult({ summary, signalBrief, aiInsights, aiOverview, biasAnalysis })
      } catch (error) {
        return errorResult(error instanceof Error ? error.message : 'Could not build summary')
      }
    },
  )

  tool(
    'generate_ai_bias_insights',
    {
      title: 'Generate AI bias insights',
      description:
        'Use the configured AI model to analyse the summary for potential bias, skew and misleading signals, store the result, and return it.',
      inputSchema: { id: z.string() },
    },
    async ({ id }) => {
      try {
        const assessment = await getAssessmentById(id)
        if (!assessment || !(await fdeCanAccess(assessment, user))) {
          return errorResult('Questionnaire not found or not accessible.')
        }
        const summary = await buildAssessmentSummary(assessment)
        const brief = deriveSignalBrief(summary)
        const generated = await generateBiasInsights(summary, brief)
        const insights = { ...generated, generatedAt: new Date().toISOString() }
        await setAssessmentAiInsights(id, insights)
        return jsonResult({ aiInsights: insights })
      } catch (error) {
        return errorResult(error instanceof Error ? error.message : 'Could not generate insights')
      }
    },
  )

  tool(
    'generate_ai_overview',
    {
      title: 'Generate AI response overview',
      description:
        'Generate and store a unified AI read-out of SME responses (executive summary, consensus, fault lines, segment insights, bias caveats, next probes, evidence quotes). Requires OpenRouter credits.',
      inputSchema: { id: z.string() },
    },
    async ({ id }) => {
      try {
        const assessment = await getAssessmentById(id)
        if (!assessment || !(await fdeCanAccess(assessment, user))) {
          return errorResult('Questionnaire not found or not accessible.')
        }
        const submissions = await listSubmissions(id)
        const summary = await buildAssessmentSummary(assessment)
        const brief = deriveSignalBrief(summary)
        const biasAnalysis = analyzeAssessment(summary, submissions)
        const generated = await generateResponseOverview(summary, brief, biasAnalysis)
        const overview = {
          ...generated,
          generatedAt: new Date().toISOString(),
          submissionCount: submissions.length,
        }
        await setAssessmentAiOverview(id, overview)
        return jsonResult({ aiOverview: overview })
      } catch (error) {
        return errorResult(error instanceof Error ? error.message : 'Could not generate overview')
      }
    },
  )

  tool(
    'get_responses',
    {
      title: 'Get anonymised responses',
      description:
        'List individual SME responses for a questionnaire without identities: segment attributes (years, AI familiarity, domain, function, region, site), answers and rationales.',
      inputSchema: { id: z.string() },
    },
    async ({ id }) => {
      const assessment = await getAssessmentById(id)
      if (!assessment || !(await fdeCanAccess(assessment, user))) {
        return errorResult('Questionnaire not found or not accessible.')
      }
      const submissions = await listSubmissions(id)
      return jsonResult({
        total: submissions.length,
        responses: submissions.map((submission, index) => ({
          index: index + 1,
          yearsExperience: submission.yearsExperience,
          aiToolExperience: submission.aiToolExperience,
          domain: submission.domain,
          functionArea: submission.functionArea,
          region: submission.region,
          site: submission.site,
          submittedAt: submission.submittedAt,
          answers: submission.answers,
          rationales: submission.rationales,
        })),
      })
    },
  )

  tool(
    'get_history',
    {
      title: 'Get questionnaire history',
      description: 'Version history/checkpoints and response count for a questionnaire.',
      inputSchema: { id: z.string() },
    },
    async ({ id }) => {
      const assessment = await getAssessmentById(id)
      if (!assessment || !(await fdeCanAccess(assessment, user))) {
        return errorResult('Questionnaire not found or not accessible.')
      }
      return jsonResult({
        id,
        title: assessment.title,
        status: assessment.status,
        submissions: await countSubmissions(id),
        versions: await listAssessmentVersions(id),
      })
    },
  )

  return server
}

mcpRouter.post('/', requireMcpKey, async (req, res, next) => {
  try {
    const server = buildServerForUser(req.user!)
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined })
    res.on('close', () => {
      void transport.close()
      void server.close()
    })
    await server.connect(transport)
    await transport.handleRequest(req, res, req.body)
  } catch (error) {
    next(error)
  }
})

mcpRouter.all('/', (_req, res) => {
  res.status(405).json({ error: 'Use POST /api/mcp with the Streamable HTTP MCP transport.' })
})
