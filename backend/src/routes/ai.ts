import { Router } from 'express'
import { z } from 'zod'
import { callOpenRouter, generateQuestionnaireDraft } from '../ai'
import { requireAuth, requireRole } from '../auth'

const generateSchema = z.object({
  processTitle: z.string().trim().min(3).max(120),
  processContext: z.string().trim().min(20).max(4000),
})

const markdownSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  title: z.string().trim().max(200).optional(),
  content: z.string().trim().min(20).max(60000),
})

function markdownTitle(fileName: string, title: string | undefined, content: string): string {
  if (title?.trim()) return title.trim()
  const heading = content.split('\n').find((line) => line.trim().startsWith('# '))
  if (heading)
    return heading
      .trim()
      .replace(/^#+\s*/, '')
      .slice(0, 120)
  return (
    fileName
      .replace(/\.(md|markdown|txt)$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim() || 'Uploaded document'
  )
}

export const aiRouter = Router()

// Server-side only: the OpenRouter key never leaves the backend.
aiRouter.post('/ping', requireAuth, requireRole('fde'), async (_req, res, next) => {
  try {
    res.json(await callOpenRouter([{ role: 'user', content: 'Reply with exactly: pong' }], 1024, 0))
  } catch (error) {
    next(error)
  }
})

aiRouter.post(
  '/generate-from-markdown',
  requireAuth,
  requireRole('fde'),
  async (req, res, next) => {
    try {
      const { fileName, title, content } = markdownSchema.parse(req.body)
      const resolvedTitle = markdownTitle(fileName, title, content)
      const limit = 12000
      const context =
        content.length > limit
          ? content.slice(0, limit) + '\n\n[Document truncated for generation.]'
          : content
      const result = await generateQuestionnaireDraft(resolvedTitle, context)
      res.json({
        ...result,
        file: {
          fileName,
          title: resolvedTitle,
          chars: content.length,
          truncated: content.length > limit,
        },
      })
    } catch (error) {
      next(error)
    }
  },
)

aiRouter.post(
  '/generate-questionnaire',
  requireAuth,
  requireRole('fde'),
  async (req, res, next) => {
    try {
      const { processTitle, processContext } = generateSchema.parse(req.body)
      res.json(await generateQuestionnaireDraft(processTitle, processContext))
    } catch (error) {
      next(error)
    }
  },
)
