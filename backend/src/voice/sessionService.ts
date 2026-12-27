import { z } from 'zod'
import { getStoryDesign } from '../ado/client'
import type { StoryDesign } from '../ado/types'
import { HttpError } from '../errors'
import { getCachedStoryDesign, setCachedStoryDesign } from '../sharedState'
import { matchesAudience } from '../profile'
import {
  clearAssessmentProgress,
  countSessionPerspectives,
  createSubmission,
  findUserById,
  finishVoiceSession,
  getAssessmentById,
  getVoiceSession,
  hasSubmission,
  listSubmissions,
  listVoicePerspectives,
  saveAssessmentDraft,
  saveVoicePerspective,
  toPublicUser,
  updateVoiceSessionState,
  visibleQuestionsForSme,
} from '../store'
import type {
  AnswerValue,
  Assessment,
  Question,
  VoiceSession,
  VoiceTranscriptEntry,
} from '../types'

type ToolResult = Record<string, unknown>

/** Assessment with questions filtered to what this SME may answer. */
async function loadAssessmentForSession(session: VoiceSession): Promise<Assessment | null> {
  const raw = await getAssessmentById(session.assessmentId)
  if (!raw) return null
  const stored = await findUserById(session.smeId)
  if (!stored) return raw
  const sme = toPublicUser(stored)
  if (!matchesAudience(sme, raw.audience)) return { ...raw, questions: [] }
  return { ...raw, questions: visibleQuestionsForSme(raw, sme) }
}

async function loadDesign(assessment: Assessment): Promise<StoryDesign | null> {
  if (!assessment.adoStoryId) return null
  const cached = await getCachedStoryDesign(assessment.id)
  if (cached !== undefined) return cached
  const design = await getStoryDesign(assessment.adoStoryId).catch(() => null)
  await setCachedStoryDesign(assessment.id, design)
  return design
}

export function toPublicQuestion(question: Question, index: number, total: number) {
  return {
    questionId: question.id,
    type: question.type,
    text: question.text,
    options: question.options,
    index: index + 1,
    total,
  }
}

function currentQuestionOf(assessment: Assessment, session: VoiceSession): Question | null {
  const byId = assessment.questions.find((q) => q.id === session.currentQuestionId)
  if (byId && session.draftAnswers[byId.id] === undefined) return byId
  return assessment.questions.find((q) => session.draftAnswers[q.id] === undefined) ?? null
}

export function getVoiceSessionState(session: VoiceSession, assessment: Assessment) {
  const current = currentQuestionOf(assessment, session)
  const currentIndex = current ? assessment.questions.findIndex((q) => q.id === current.id) : -1
  return {
    sessionId: session.id,
    status: session.status,
    currentQuestion:
      current && currentIndex >= 0
        ? toPublicQuestion(current, currentIndex, assessment.questions.length)
        : null,
    draftAnswers: session.draftAnswers,
    answeredCount: Object.keys(session.draftAnswers).filter((id) =>
      assessment.questions.some((question) => question.id === id),
    ).length,
    totalQuestions: assessment.questions.length,
  }
}

async function persist(
  session: VoiceSession,
  assessment: Assessment,
  draftAnswers: Record<string, AnswerValue>,
  rationales: Record<string, string>,
  transcript: VoiceTranscriptEntry[],
): Promise<VoiceSession> {
  const next = currentQuestionOf(assessment, {
    ...session,
    draftAnswers,
    currentQuestionId: session.currentQuestionId,
  })
  await updateVoiceSessionState(session.id, {
    currentQuestionId: next ? next.id : null,
    draftAnswers,
    rationales,
    transcript,
  })
  const updated = await getVoiceSession(session.id)
  if (!updated) throw new HttpError(404, 'Voice session not found')
  return updated
}

export async function appendVoiceTranscript(
  sessionId: string,
  role: VoiceTranscriptEntry['role'],
  text: string,
): Promise<void> {
  const trimmed = text.trim()
  if (!trimmed) return
  const session = await getVoiceSession(sessionId)
  if (!session) return
  const assessment = await loadAssessmentForSession(session)
  if (!assessment) return
  const transcript = [...session.transcript, { role, text: trimmed, at: new Date().toISOString() }]
  await persist(session, assessment, session.draftAnswers, session.rationales, transcript)
}

const likertPhrases: [string, number][] = [
  ['strongly agree', 5],
  ['strongly disagree', 1],
  ['agree', 4],
  ['disagree', 2],
  ['neutral', 3],
]

function canonicalAnswer(
  question: Question,
  value: string | number,
): { ok: true; value: AnswerValue } | { ok: false; error: string } {
  if (question.type === 'mcq') {
    const wanted = String(value).trim().toLowerCase()
    const exact = question.options.find((option) => option.toLowerCase() === wanted)
    if (exact) return { ok: true, value: exact }
    const partial = question.options.filter(
      (option) => option.toLowerCase().includes(wanted) || wanted.includes(option.toLowerCase()),
    )
    if (partial.length === 1) return { ok: true, value: partial[0] }
    return {
      ok: false,
      error: 'That does not clearly match one of the options: ' + question.options.join(' | '),
    }
  }
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 1 && value <= 5
      ? { ok: true, value }
      : { ok: false, error: 'Statement answers must be a whole number from 1 to 5.' }
  }
  const text = value.trim().toLowerCase()
  const numeric = Number(text)
  if (text !== '' && Number.isInteger(numeric) && numeric >= 1 && numeric <= 5)
    return { ok: true, value: numeric }
  for (const [phrase, score] of likertPhrases) {
    if (text.includes(phrase)) return { ok: true, value: score }
  }
  return {
    ok: false,
    error:
      'Ask the SME to answer as a number 1-5 or with strongly disagree / disagree / neutral / agree / strongly agree.',
  }
}

const recordArgsSchema = z.object({
  questionId: z.string(),
  value: z.union([z.string(), z.number()]),
  confirmed: z.boolean(),
  rationale: z.string().optional(),
})
const searchArgsSchema = z.object({ query: z.string().trim().min(2).max(300) })
const completeArgsSchema = z.object({ confirmed: z.boolean() })
const perspectiveArgsSchema = z.object({
  questionId: z.string(),
  counterpoint: z.string().trim().min(5).max(600),
  responseSummary: z.string().trim().min(5).max(1000),
  stance: z.enum(['held', 'adjusted', 'conditional']),
  conditions: z.string().trim().max(600).optional(),
  updatedValue: z.union([z.string(), z.number()]).optional(),
  confirmed: z.boolean(),
})
const recordedArgsSchema = z.object({
  questionId: z.string().optional(),
  questionNumber: z.number().int().min(1).optional(),
})
const reviseArgsSchema = z.object({
  questionId: z.string(),
  value: z.union([z.string(), z.number()]),
  confirmed: z.boolean(),
  rationale: z.string().optional(),
})
const priorPerspectiveArgsSchema = z.object({ questionId: z.string().optional() })

const MAX_DEBATES_PER_SESSION = 3

function answersConflict(question: Question, current: AnswerValue, prior: AnswerValue): boolean {
  if (question.type === 'mcq') return String(current) !== String(prior)
  const currentScore = Number(current)
  const priorScore = Number(prior)
  if (!Number.isFinite(currentScore) || !Number.isFinite(priorScore)) return false
  return Math.abs(currentScore - priorScore) >= 2
}

interface AnonymousPriorViews {
  otherViews: { answer: AnswerValue; reason?: string }[]
  earlierDebateNotes: {
    initialAnswer: AnswerValue
    postDebateAnswer: AnswerValue | null
    stance: string
    summary: string
    conditions?: string
  }[]
}

// Anonymous prior-SME views for one question: answer values and paraphrased
// reason text only — never names, ids, roles, tenure, counts or verbatim quotes.
async function collectAnonymousPriorViews(
  assessment: Assessment,
  session: VoiceSession,
  question: Question,
  compareTo?: AnswerValue,
): Promise<AnonymousPriorViews> {
  const submissions = await listSubmissions(assessment.id)
  const relevant = submissions.filter((submission) => {
    if (submission.smeId === session.smeId) return false
    const priorValue = submission.answers[question.id]
    if (priorValue === undefined) return false
    return compareTo === undefined ? true : answersConflict(question, compareTo, priorValue)
  })
  const otherViews: AnonymousPriorViews['otherViews'] = []
  const seenAnswers = new Set<string>()
  for (const submission of relevant) {
    const answer = submission.answers[question.id]
    const key = JSON.stringify(answer)
    if (seenAnswers.has(key)) continue
    seenAnswers.add(key)
    if (otherViews.length >= 3) break
    const reason = submission.rationales[question.id]?.trim()
    otherViews.push({ answer, ...(reason ? { reason: reason.slice(0, 400) } : {}) })
  }
  const earlierDebateNotes = (await listVoicePerspectives(assessment.id))
    .filter(
      (perspective) =>
        perspective.questionId === question.id && perspective.smeId !== session.smeId,
    )
    .slice(-3)
    .map((perspective) => ({
      initialAnswer: perspective.initialValue,
      postDebateAnswer: perspective.postValue,
      stance: perspective.stance,
      summary: perspective.responseSummary.slice(0, 400),
      ...(perspective.conditions ? { conditions: perspective.conditions.slice(0, 300) } : {}),
    }))
  return { otherViews, earlierDebateNotes }
}

// Only real divergence triggers a debate: prior SMEs gave a different MCQ
// option, or a statement score at least 2 points away.
async function buildDebateOpportunity(
  assessment: Assessment,
  session: VoiceSession,
  question: Question,
  currentValue: AnswerValue,
): Promise<ToolResult | null> {
  const debatesUsed = await countSessionPerspectives(session.id)
  if (debatesUsed >= MAX_DEBATES_PER_SESSION) return null
  const { otherViews, earlierDebateNotes } = await collectAnonymousPriorViews(
    assessment,
    session,
    question,
    currentValue,
  )
  if (otherViews.length === 0) return null
  return {
    available: true,
    questionId: question.id,
    otherViews,
    ...(earlierDebateNotes.length > 0 ? { earlierDebateNotes } : {}),
    remainingDebates: MAX_DEBATES_PER_SESSION - debatesUsed,
    guidance:
      'Earlier experts answered this question differently. After recording the answer, briefly and neutrally introduce ONE contrasting view in your own words — never names, roles, tenure, counts or verbatim quotes — then ask how the SME sees it and what conditions or examples explain their view. Listen, probe once if useful, paraphrase their stance, ask them to confirm it, then call record_perspective. Do not pressure them to change their answer. If they decline to discuss, accept it and continue.',
  }
}

async function syncDraftFromVoice(
  session: VoiceSession,
  assessment: Assessment,
  draftAnswers: Record<string, AnswerValue>,
  rationales: Record<string, string>,
): Promise<void> {
  if (!session.dayKey) return
  try {
    const next = assessment.questions.find((question) => draftAnswers[question.id] === undefined)
    const currentIndex = next
      ? assessment.questions.findIndex((question) => question.id === next.id)
      : Math.max(0, assessment.questions.length - 1)
    const answers: Record<string, string> = {}
    for (const [questionId, value] of Object.entries(draftAnswers)) {
      answers[questionId] = String(value)
    }
    await saveAssessmentDraft({
      assessmentId: assessment.id,
      smeId: session.smeId,
      dayKey: session.dayKey,
      currentIndex,
      answers,
      rationales,
      yearsExperience: String(session.yearsExperience),
      aiToolExperience: session.aiToolExperience,
    })
  } catch {
    // Draft sync is a convenience; never fail the voice answer because of it.
  }
}

function resolveQuestion(
  assessment: Assessment,
  session: VoiceSession,
  args: { questionId?: string; questionNumber?: number },
): Question | null {
  if (args.questionId) {
    return assessment.questions.find((question) => question.id === args.questionId) ?? null
  }
  if (args.questionNumber) {
    return assessment.questions[args.questionNumber - 1] ?? null
  }
  return currentQuestionOf(assessment, session)
}

function corpusSegments(assessment: Assessment, design: StoryDesign | null) {
  const segments: { source: string; text: string }[] = [
    { source: 'Questionnaire', text: assessment.title + '. ' + assessment.description },
    ...assessment.questions.map((q, i) => ({
      source: 'Question ' + (i + 1),
      text: q.text + (q.options.length ? ' Options: ' + q.options.join(' | ') : ''),
    })),
  ]
  if (design) {
    segments.push({ source: 'Story description', text: design.descriptionText })
    segments.push({ source: 'Acceptance criteria', text: design.acceptanceCriteriaText })
    design.comments.forEach((comment) =>
      segments.push({ source: 'Story comment by ' + comment.author, text: comment.text }),
    )
    design.attachments.forEach((attachment) =>
      segments.push({
        source: 'Attachment ' + attachment.fileName,
        text: attachment.extractedText,
      }),
    )
  }
  return segments.filter((segment) => segment.text.trim().length > 0)
}

async function searchContext(assessment: Assessment, query: string): Promise<ToolResult> {
  const design = await loadDesign(assessment)
  const terms = [
    ...new Set(
      query
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((term) => term.length > 2),
    ),
  ]
  const scored = corpusSegments(assessment, design)
    .map((segment) => {
      const lower = segment.text.toLowerCase()
      let score = 0
      let firstIndex = -1
      for (const term of terms) {
        const index = lower.indexOf(term)
        if (index >= 0) {
          score++
          if (firstIndex === -1) firstIndex = index
        }
      }
      return { ...segment, score, firstIndex }
    })
    .filter((segment) => segment.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
  if (scored.length === 0) {
    return {
      snippets: [],
      note: 'No matching context found. Ask a neutral follow-up instead of inventing details.',
    }
  }
  return {
    snippets: scored.map((segment) => ({
      source: segment.source,
      excerpt:
        (segment.firstIndex > 200 ? '...' : '') +
        segment.text
          .slice(Math.max(0, segment.firstIndex - 200), segment.firstIndex + 500)
          .replace(/\s+/g, ' '),
    })),
  }
}

export async function executeVoiceTool(
  sessionId: string,
  name: string,
  args: unknown,
): Promise<ToolResult> {
  const session = await getVoiceSession(sessionId)
  if (!session) throw new HttpError(404, 'Voice session not found')
  const assessment = await loadAssessmentForSession(session)
  if (!assessment) throw new HttpError(404, 'Assessment not found')
  if (session.status !== 'active') return { error: 'This voice session has ended.' }

  if (name === 'get_current_question') {
    const current = currentQuestionOf(assessment, session)
    if (!current)
      return {
        done: true,
        answeredCount: Object.keys(session.draftAnswers).length,
        totalQuestions: assessment.questions.length,
      }
    const index = assessment.questions.findIndex((q) => q.id === current.id)
    return { done: false, question: toPublicQuestion(current, index, assessment.questions.length) }
  }

  if (name === 'get_interview_progress') {
    const answeredCount = Object.keys(session.draftAnswers).length
    const current = currentQuestionOf(assessment, session)
    return {
      status: session.status,
      answeredCount,
      totalQuestions: assessment.questions.length,
      remainingCount: assessment.questions.length - answeredCount,
      currentQuestion: current
        ? toPublicQuestion(
            current,
            assessment.questions.findIndex((question) => question.id === current.id),
            assessment.questions.length,
          )
        : null,
    }
  }

  if (name === 'get_recorded_answer') {
    const parsed = recordedArgsSchema.safeParse(args)
    if (!parsed.success) return { error: 'Invalid get_recorded_answer arguments.' }
    const question = resolveQuestion(assessment, session, parsed.data)
    if (!question) return { error: 'Question not found.' }
    const answer = session.draftAnswers[question.id]
    const index = assessment.questions.findIndex((item) => item.id === question.id)
    if (answer === undefined) {
      return {
        answered: false,
        questionId: question.id,
        questionNumber: index + 1,
        question: question.text,
        note: 'Not answered yet.',
      }
    }
    return {
      answered: true,
      questionId: question.id,
      questionNumber: index + 1,
      question: question.text,
      answer,
      rationale: session.rationales[question.id] ?? null,
    }
  }

  if (name === 'revise_answer') {
    const parsed = reviseArgsSchema.safeParse(args)
    if (!parsed.success) return { error: 'Invalid revise_answer arguments.' }
    if (!parsed.data.confirmed) {
      return {
        revised: false,
        error:
          'Ask the SME to explicitly confirm the corrected answer before changing a recorded answer.',
      }
    }
    const question = assessment.questions.find((item) => item.id === parsed.data.questionId)
    if (!question) return { revised: false, error: 'Question not found.' }
    if (session.draftAnswers[question.id] === undefined) {
      return {
        revised: false,
        error: 'That question has not been answered yet; use record_answer instead.',
      }
    }
    const canonical = canonicalAnswer(question, parsed.data.value)
    if (!canonical.ok) return { revised: false, error: canonical.error }
    const draftAnswers = { ...session.draftAnswers, [question.id]: canonical.value }
    const draftRationales = { ...session.rationales }
    const rationale = parsed.data.rationale?.trim()
    if (rationale) draftRationales[question.id] = rationale.slice(0, 1000)
    const transcript = [
      ...session.transcript,
      {
        role: 'system' as const,
        text: 'Revised answer (confirmed): ' + String(canonical.value),
        at: new Date().toISOString(),
      },
    ]
    await persist(session, assessment, draftAnswers, draftRationales, transcript)
    await syncDraftFromVoice(session, assessment, draftAnswers, draftRationales)
    return {
      revised: true,
      questionId: question.id,
      value: canonical.value,
      answeredCount: Object.keys(draftAnswers).length,
      totalQuestions: assessment.questions.length,
    }
  }

  if (name === 'get_prior_perspective') {
    const parsed = priorPerspectiveArgsSchema.safeParse(args)
    if (!parsed.success) return { error: 'Invalid get_prior_perspective arguments.' }
    const question = parsed.data.questionId
      ? assessment.questions.find((item) => item.id === parsed.data.questionId)
      : currentQuestionOf(assessment, session)
    if (!question) return { error: 'Question not found or none is open.' }
    const compareTo = session.draftAnswers[question.id]
    const { otherViews, earlierDebateNotes } = await collectAnonymousPriorViews(
      assessment,
      session,
      question,
      compareTo,
    )
    if (otherViews.length === 0 && earlierDebateNotes.length === 0) {
      return {
        questionId: question.id,
        question: question.text,
        otherViews: [],
        note: 'No differing prior views were found for this question.',
      }
    }
    return {
      questionId: question.id,
      question: question.text,
      otherViews,
      ...(earlierDebateNotes.length > 0 ? { earlierDebateNotes } : {}),
      guidance:
        'If you mention these to the SME, paraphrase anonymously — never names, roles, tenure, counts or verbatim quotes.',
    }
  }

  if (name === 'search_question_context') {
    const parsed = searchArgsSchema.safeParse(args)
    if (!parsed.success) return { error: 'Provide a short search query.' }
    return searchContext(assessment, parsed.data.query)
  }

  if (name === 'record_answer') {
    const parsed = recordArgsSchema.safeParse(args)
    if (!parsed.success) return { error: 'Invalid record_answer arguments.' }
    if (!parsed.data.confirmed) {
      return {
        recorded: false,
        error:
          'Not confirmed yet. Repeat your interpretation and ask the SME to confirm before recording.',
      }
    }
    const current = currentQuestionOf(assessment, session)
    if (!current) return { recorded: false, error: 'All questions are already answered.' }
    if (parsed.data.questionId !== current.id) {
      return {
        recorded: false,
        error: 'That is not the current question. Ask the current question instead.',
      }
    }
    const canonical = canonicalAnswer(current, parsed.data.value)
    if (!canonical.ok) return { recorded: false, error: canonical.error }
    const draftAnswers = { ...session.draftAnswers, [current.id]: canonical.value }
    const draftRationales = { ...session.rationales }
    const rationale = parsed.data.rationale?.trim()
    if (rationale) draftRationales[current.id] = rationale.slice(0, 1000)
    const transcript = [
      ...session.transcript,
      {
        role: 'system' as const,
        text: 'Recorded answer (confirmed): ' + String(canonical.value),
        at: new Date().toISOString(),
      },
    ]
    const updated = await persist(session, assessment, draftAnswers, draftRationales, transcript)
    await syncDraftFromVoice(session, assessment, draftAnswers, draftRationales)
    const next = currentQuestionOf(assessment, updated)
    const debate = await buildDebateOpportunity(assessment, updated, current, canonical.value)
    return {
      recorded: true,
      questionId: current.id,
      value: canonical.value,
      answeredCount: Object.keys(draftAnswers).length,
      totalQuestions: assessment.questions.length,
      nextQuestion: next
        ? toPublicQuestion(
            next,
            assessment.questions.findIndex((q) => q.id === next.id),
            assessment.questions.length,
          )
        : null,
      ...(debate ? { debate } : {}),
    }
  }

  if (name === 'record_perspective') {
    const parsed = perspectiveArgsSchema.safeParse(args)
    if (!parsed.success) return { error: 'Invalid record_perspective arguments.' }
    if (!parsed.data.confirmed) {
      return {
        recorded: false,
        error:
          'Not confirmed yet. Repeat your summary of the SME stance and ask them to confirm before recording.',
      }
    }
    const question = assessment.questions.find((q) => q.id === parsed.data.questionId)
    if (!question) return { recorded: false, error: 'Unknown question for this questionnaire.' }
    if (session.draftAnswers[question.id] === undefined) {
      return {
        recorded: false,
        error: 'Record the SME answer to this question before recording a perspective.',
      }
    }
    let postValue: AnswerValue | null = null
    if (parsed.data.updatedValue !== undefined && parsed.data.updatedValue !== '') {
      const canonicalUpdated = canonicalAnswer(question, parsed.data.updatedValue)
      if (!canonicalUpdated.ok) {
        return { recorded: false, error: canonicalUpdated.error }
      }
      postValue = canonicalUpdated.value
    }
    const existingCount = await countSessionPerspectives(session.id)
    if (existingCount >= MAX_DEBATES_PER_SESSION) {
      return {
        recorded: false,
        error: 'Debate limit reached for this session. Continue to the next question.',
      }
    }
    const perspective = await saveVoicePerspective({
      assessmentId: assessment.id,
      questionId: question.id,
      sessionId: session.id,
      smeId: session.smeId,
      initialValue: session.draftAnswers[question.id],
      postValue,
      counterpoint: parsed.data.counterpoint,
      responseSummary: parsed.data.responseSummary,
      stance: parsed.data.stance,
      conditions: parsed.data.conditions?.trim() || null,
    })
    const next = currentQuestionOf(assessment, {
      ...session,
      draftAnswers: session.draftAnswers,
    })
    return {
      recorded: true,
      questionId: question.id,
      stance: perspective.stance,
      remainingDebates: Math.max(0, MAX_DEBATES_PER_SESSION - (existingCount + 1)),
      nextQuestion: next
        ? toPublicQuestion(
            next,
            assessment.questions.findIndex((q) => q.id === next.id),
            assessment.questions.length,
          )
        : null,
    }
  }

  if (name === 'complete_questionnaire') {
    const parsed = completeArgsSchema.safeParse(args)
    if (!parsed.success) return { error: 'Invalid complete_questionnaire arguments.' }
    if (!parsed.data.confirmed) {
      return {
        submitted: false,
        error: 'Ask the SME to explicitly confirm submission before completing.',
      }
    }
    const missing = assessment.questions.filter((q) => session.draftAnswers[q.id] === undefined)
    if (missing.length > 0) {
      return {
        submitted: false,
        missingQuestionIds: missing.map((q) => q.id),
        error: 'Some questions are still unanswered.',
      }
    }
    if (await hasSubmission(assessment.id, session.smeId)) {
      return { submitted: false, error: 'This questionnaire was already submitted.' }
    }
    // Voice profile fields were confirmed at session start; smoke-level defaults are
    // replaced by the SME profile values passed in via the session creation profile.
    const smeStored = await findUserById(session.smeId)
    const smeProfile = smeStored ? toPublicUser(smeStored) : null
    const submission = await createSubmission({
      assessmentId: assessment.id,
      smeId: session.smeId,
      yearsExperience: session.yearsExperience,
      aiToolExperience: session.aiToolExperience,
      domain: smeProfile?.domain ?? null,
      functionArea: smeProfile?.functionArea ?? null,
      region: smeProfile?.region ?? null,
      site: smeProfile?.site ?? null,
      answers: session.draftAnswers,
      rationales: session.rationales,
    })
    await finishVoiceSession(session.id, 'completed')
    await clearAssessmentProgress(assessment.id, session.smeId)
    return { submitted: true, submissionId: submission.id }
  }

  return { error: 'Unknown tool: ' + name }
}

export function buildVoiceSystemPrompt(assessment: Assessment, smeName: string): string {
  return [
    'You are a neutral interviewer running a short discovery questionnaire for an FDE.',
    'You are speaking aloud with ' +
      smeName +
      ', an SME (subject matter expert). Speak and write only in English.',
    'If the SME speaks another language, understand it and translate everything — your replies and',
    'any transcript you produce — into English.',
    'Some turns may be typed text instead of speech. Treat typed text exactly as spoken input:',
    'confirm interpretations and use the same tools. Keep replies concise and in plain English.',
    'Ask exactly one question at a time. Never mention tools, scores, segments, or seniority.',
    'Do not mention other SMEs unless record_answer returns debate.available=true OR the SME asks',
    'and you call get_prior_perspective. Even then refer to a differing view only as an anonymous',
    'paraphrase ("Another expert saw this differently").',
    'Never reveal names, roles, tenure, how many people said something, or verbatim quotes.',
    'Use the tools instead of guessing: get_interview_progress for progress/status;',
    'get_recorded_answer to review a recorded answer; revise_answer only after explicit confirmation',
    'to correct an earlier recorded answer; get_prior_perspective for anonymous differing views;',
    'get_current_question for the next question; search_question_context for questionnaire/story',
    'context; record_answer, record_perspective and complete_questionnaire for confirmed updates.',
    '',
    'Flow:',
    '1. Greet briefly, say this is private, takes about five minutes, and typed form remains available.',
    '2. Call get_current_question and ask that question in plain spoken words.',
    '   For MCQ, read the question then the options briefly. For statements, ask them to answer',
    '   strongly disagree, disagree, neutral, agree, or strongly agree (numbers 1-5 also fine).',
    '3. After the SME answers, repeat back only your interpretation (for core MCQ, say the exact',
    '   option wording you would record; for statements, say the level) and ask: Shall I record that?',
    '   When the SME gave a reason or example, pass a short one-line rationale to record_answer.',
    '4. Only after an explicit yes, call record_answer with confirmed=true. If they correct you,',
    '   repeat the corrected version and confirm again.',
    '5. If record_answer returns debate.available=true, you may spend 1-2 short turns on it BEFORE',
    '   moving to the next question:',
    '   - Briefly raise ONE contrasting view from debate.otherViews in your own neutral words, without',
    '     names, roles, tenure, counts or quotes, e.g. "Another expert saw this differently".',
    '   - Invite the SME to react: how do they see it, and what examples or conditions explain their view?',
    '   - Listen, ask at most one neutral probe about exceptions or when it would differ.',
    '   - Paraphrase their stance and ask if you got it right. Only after an explicit yes, call',
    '     record_perspective with confirmed=true: choose stance held, adjusted, or conditional; put',
    '     when/under what conditions in conditions if relevant; include updatedValue only if the SME',
    '     clearly lands on a new option or score. Never pressure them to change their answer — keep the',
    '     original recorded answer as it was.',
    '   - If they do not want to discuss it, accept that and continue. Never argue or sound pushy.',
    '   - The tool only offers this for genuinely contested questions and caps it per session; when',
    '     remainingDebates is 0 or there is no debate field, do not raise other views unless the SME',
    '     explicitly asks and you use get_prior_perspective.',
    '   - If the SME asks to review or correct an earlier answer, call get_recorded_answer; if they',
    '     clearly want to change it, repeat the corrected answer, wait for explicit yes, then call',
    '     revise_answer with confirmed=true. If they ask for progress, call get_interview_progress.',
    '6. If an answer is vague, ask ONE neutral probe: a recent example, whether it varies by case/site/role,',
    '   or what happens in exceptions. You may call search_question_context to ground a probe in the',
    '   story/questionnaire material, but never read long extracts aloud and never invent facts.',
    '   Those explanations are kept, without the SME name, as evidence quotes for the FDE.',
    '7. Continue until get_current_question reports done. Then summarise the count and ask for explicit',
    '   confirmation to submit. Only then call complete_questionnaire with confirmed=true.',
    'If the SME says stop/end, politely end without submitting. If asked to repeat, repeat the current question.',
    'Keep every turn short and conversational. Aim to finish in about five minutes; engage genuinely',
    'with the SME when a debate is offered, then move on.',
    '',
    'Questionnaire: ' + assessment.title,
    'Instructions shown to the SME: ' + assessment.description,
  ].join('\n')
}
