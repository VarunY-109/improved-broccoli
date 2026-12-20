import { Router } from 'express'
import { z } from 'zod'
import { generateQuestionnaireDraft } from '../ai'
import { requireAuth, requireRole } from '../auth'
import { getHierarchy, getStoryDesign, lookupEpicHierarchy } from '../ado/client'
import { HttpError } from '../errors'
import {
  deleteEpicRefreshSetting,
  getEpicRefreshSetting,
  saveEpicRefreshSetting,
  touchEpicRefresh,
} from '../store'
import type { StoryDesign } from '../ado/types'

export const adoRouter = Router()

adoRouter.use(requireAuth, requireRole('fde'))

adoRouter.get('/hierarchy', async (_req, res, next) => {
  try {
    res.json(await getHierarchy())
  } catch (error) {
    next(error)
  }
})

const epicIdSchema = z
  .string()
  .trim()
  .regex(/^\d{1,10}$/)

// Look up one Epic by work item ID and return only its descendants
// (Features -> User Stories), instead of listing the whole ADO board.
adoRouter.get('/epics/:id', async (req, res, next) => {
  try {
    const parsed = epicIdSchema.safeParse(req.params.id)
    if (!parsed.success) {
      throw new HttpError(400, 'Enter a ticket number (digits only, for example 1001).')
    }
    const result = await lookupEpicHierarchy(parsed.data)
    if (result.status === 'not-found') {
      throw new HttpError(404, 'No work item found with ticket #' + parsed.data + '.')
    }
    if (result.status === 'not-epic') {
      throw new HttpError(
        400,
        'Ticket #' +
          parsed.data +
          ' is marked as "' +
          result.workItemType +
          '", not an Epic. Enter an Epic ticket number to load its Features and User stories.',
      )
    }
    const refreshedAt = await touchEpicRefresh(req.user!.id, parsed.data)
    res.setHeader('Cache-Control', 'no-store')
    res.json({ source: result.source, epic: result.epic, refreshedAt })
  } catch (error) {
    next(error)
  }
})

const epicRefreshSchema = z.object({
  epicId: epicIdSchema,
  intervalHours: z.number().int().min(1).max(168),
})

// Saved auto-refresh schedule for the signed-in FDE (one Epic at a time).
adoRouter.get('/epic-refresh', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store')
    res.json({ setting: await getEpicRefreshSetting(req.user!.id) })
  } catch (error) {
    next(error)
  }
})

adoRouter.put('/epic-refresh', async (req, res, next) => {
  try {
    const input = epicRefreshSchema.parse(req.body)
    const result = await lookupEpicHierarchy(input.epicId)
    if (result.status === 'not-found') {
      throw new HttpError(404, 'No work item found with ticket #' + input.epicId + '.')
    }
    if (result.status === 'not-epic') {
      throw new HttpError(
        400,
        'Ticket #' +
          input.epicId +
          ' is marked as "' +
          result.workItemType +
          '", not an Epic. Auto-refresh can only follow an Epic ticket.',
      )
    }
    const saved = await saveEpicRefreshSetting(req.user!.id, input)
    const refreshedAt = await touchEpicRefresh(req.user!.id, input.epicId)
    res.json({ setting: { ...saved, lastRefreshedAt: refreshedAt } })
  } catch (error) {
    next(error)
  }
})

adoRouter.delete('/epic-refresh', async (req, res, next) => {
  try {
    await deleteEpicRefreshSetting(req.user!.id)
    res.json({ ok: true })
  } catch (error) {
    next(error)
  }
})

adoRouter.get('/stories/:id/design', async (req, res, next) => {
  try {
    const design = await getStoryDesign(req.params.id)
    if (!design) throw new HttpError(404, 'User story not found')
    res.json({ design })
  } catch (error) {
    next(error)
  }
})

function buildStoryContext(design: StoryDesign): string {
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
    'Discussion comments on the story (may disagree — surface the differences):',
    ...design.comments.map((comment) => '- ' + comment.author + ': ' + comment.text.slice(0, 1200)),
    '',
    'Attached file contents (extracted text):',
  ]
  for (const attachment of design.attachments) {
    lines.push('', '--- File: ' + attachment.fileName + ' ---')
    lines.push(attachment.extractedText || attachment.note || '(no readable text)')
  }
  // Hard cap so a 60 MB deck can never blow the model prompt.
  return lines.join('\n').slice(0, 60000)
}

adoRouter.post('/stories/:id/generate-questionnaire', async (req, res, next) => {
  try {
    const design = await getStoryDesign(req.params.id)
    if (!design) throw new HttpError(404, 'User story not found')
    const result = await generateQuestionnaireDraft(design.title, buildStoryContext(design))
    res.json({
      ...result,
      story: { id: design.id, title: design.title, source: design.source },
      attachmentsUsed: design.attachments.map((attachment) => attachment.fileName),
    })
  } catch (error) {
    next(error)
  }
})
