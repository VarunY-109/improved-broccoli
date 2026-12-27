import { Router } from 'express'
import { z } from 'zod'
import { requireAuth, requireRole } from '../auth'
import { config } from '../config'
import { HttpError } from '../errors'
import { createVoiceTicket } from '../sharedState'
import { matchesAudience } from '../profile'
import {
  createVoiceSession,
  deleteVoiceSession,
  finishVoiceSession,
  getAssessmentById,
  getAssessmentDraft,
  getResumableVoiceSession,
  getVoiceSession,
  hasSubmission,
  listVoiceSessionsForUser,
  pauseVoiceSession,
  renameVoiceSession,
  visibleQuestionsForSme,
} from '../store'
import { getVoiceSessionState } from '../voice/sessionService'
import type { AnswerValue } from '../types'

const dayKeySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)

const createSessionSchema = z.object({
  assessmentId: z.string().min(1),
  yearsExperience: z.number().int().min(0).max(60),
  aiToolExperience: z.enum(['none', 'basic', 'regular', 'advanced']),
  // SME's local calendar day (YYYY-MM-DD) used for same-day resume.
  dayKey: dayKeySchema.optional(),
})

function serverDayKey(): string {
  const now = new Date()
  return (
    now.getFullYear() +
    '-' +
    String(now.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(now.getDate()).padStart(2, '0')
  )
}

export const voiceRouter = Router()

voiceRouter.use(requireAuth, requireRole('sme'))

// Creates or resumes a DB-backed voice session and returns a one-time 60s
// ticket for the bridge WebSocket. Same-day active/paused sessions resume
// where the SME left off; stale sessions from a previous day are ended and a
// fresh session starts from the latest questions (seeded from any same-day
// typed draft so cross-mode progress is kept).
voiceRouter.post('/sessions', async (req, res, next) => {
  try {
    if (!config.gemini.apiKey) {
      throw new HttpError(
        503,
        'Voice mode is not configured yet (GEMINI_API_KEY missing on the server). You can use the typed form.',
      )
    }
    const input = createSessionSchema.parse(req.body)
    const dayKey = input.dayKey ?? serverDayKey()
    const rawAssessment = await getAssessmentById(input.assessmentId)
    if (
      !rawAssessment ||
      rawAssessment.status !== 'published' ||
      !matchesAudience(req.user!, rawAssessment.audience)
    ) {
      throw new HttpError(404, 'Published assessment not found')
    }
    const assessment = {
      ...rawAssessment,
      questions: visibleQuestionsForSme(rawAssessment, req.user!),
    }
    if (await hasSubmission(assessment.id, req.user!.id)) {
      throw new HttpError(409, 'You have already submitted this questionnaire')
    }

    const existing = await getResumableVoiceSession(req.user!.id, assessment.id)
    if (existing && existing.dayKey === dayKey) {
      res.status(200).json({
        sessionId: existing.id,
        ticket: await createVoiceTicket(existing.id, req.user!.id),
        model: existing.model,
        wsPath: '/api/voice/live',
        ticketExpiresInSeconds: 60,
        resumed: true,
        dayKey,
      })
      return
    }
    if (existing) {
      // Stale from an earlier day: abandon it and move on to the current set.
      await finishVoiceSession(existing.id, 'ended')
    }

    const draft = await getAssessmentDraft(assessment.id, req.user!.id)
    const initialAnswers: Record<string, AnswerValue> = {}
    const initialRationales: Record<string, string> = {}
    if (draft && draft.dayKey === dayKey) {
      for (const question of assessment.questions) {
        const answer = draft.answers[question.id]
        if (answer === undefined || answer === '') continue
        if (question.type === 'statement') {
          const numeric = Number(answer)
          if (Number.isInteger(numeric) && numeric >= 1 && numeric <= 5) {
            initialAnswers[question.id] = numeric
          }
        } else if (question.options.includes(answer)) {
          initialAnswers[question.id] = answer
        }
        const rationale = draft.rationales[question.id]?.trim()
        if (rationale) initialRationales[question.id] = rationale
      }
    }
    const firstUnanswered =
      assessment.questions.find((question) => initialAnswers[question.id] === undefined) ?? null

    const session = await createVoiceSession({
      smeId: req.user!.id,
      assessmentId: assessment.id,
      title: assessment.title,
      model: config.gemini.liveModel,
      firstQuestionId: firstUnanswered?.id ?? null,
      yearsExperience: input.yearsExperience,
      aiToolExperience: input.aiToolExperience,
      dayKey,
      initialAnswers,
      initialRationales,
    })
    res.status(201).json({
      sessionId: session.id,
      ticket: await createVoiceTicket(session.id, req.user!.id),
      model: session.model,
      wsPath: '/api/voice/live',
      ticketExpiresInSeconds: 60,
      resumed: false,
      dayKey,
    })
  } catch (error) {
    next(error)
  }
})

// Global ChatGPT-style history for the signed-in SME (all assessments).
voiceRouter.get('/sessions', async (req, res, next) => {
  try {
    res.json({ sessions: await listVoiceSessionsForUser(req.user!.id) })
  } catch (error) {
    next(error)
  }
})

voiceRouter.get('/sessions/:id', async (req, res, next) => {
  try {
    const session = await getVoiceSession(req.params.id)
    if (!session || session.smeId !== req.user!.id)
      throw new HttpError(404, 'Voice session not found')
    const rawAssessment = await getAssessmentById(session.assessmentId)
    if (!rawAssessment) throw new HttpError(404, 'Assessment not found')
    const assessment = {
      ...rawAssessment,
      questions: visibleQuestionsForSme(rawAssessment, req.user!),
    }
    const state = getVoiceSessionState(session, assessment)
    res.json({
      session: {
        id: session.id,
        assessmentId: session.assessmentId,
        assessmentTitle: assessment.title,
        title: session.title.trim() || assessment.title,
        status: session.status,
        dayKey: session.dayKey,
        answeredCount: Object.keys(session.draftAnswers).length,
        totalQuestions: assessment.questions.length,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
      },
      state,
      transcript: session.transcript,
    })
  } catch (error) {
    next(error)
  }
})

const renameSchema = z.object({ title: z.string().trim().min(1).max(120) })

voiceRouter.patch('/sessions/:id', async (req, res, next) => {
  try {
    const input = renameSchema.parse(req.body)
    const updated = await renameVoiceSession(req.params.id, req.user!.id, input.title)
    if (!updated) throw new HttpError(404, 'Voice session not found')
    res.json({ ok: true, title: input.title })
  } catch (error) {
    next(error)
  }
})

voiceRouter.delete('/sessions/:id', async (req, res, next) => {
  try {
    const removed = await deleteVoiceSession(req.params.id, req.user!.id)
    if (!removed) throw new HttpError(404, 'Voice session not found')
    res.json({ ok: true })
  } catch (error) {
    next(error)
  }
})

// Explicitly ending pauses the session so it can still be resumed later today.
voiceRouter.post('/sessions/:id/end', async (req, res, next) => {
  try {
    const session = await getVoiceSession(req.params.id)
    if (!session || session.smeId !== req.user!.id)
      throw new HttpError(404, 'Voice session not found')
    if (session.status === 'active') await pauseVoiceSession(session.id)
    res.json({ ok: true })
  } catch (error) {
    next(error)
  }
})
