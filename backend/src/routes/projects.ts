import { Router } from 'express'
import { z } from 'zod'
import { requireAuth, requireRole } from '../auth'
import { HttpError } from '../errors'
import { extractAttachmentText } from '../ado/extractText'
import { fdesShareTeam } from '../profile'
import {
  createProject,
  createProjectFile,
  deleteProjectFile,
  findUserById,
  getProjectById,
  listProjectFiles,
  listProjectsForUser,
  setProjectEpic,
  toPublicUser,
} from '../store'
import type { Project, PublicUser } from '../types'

const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().default(''),
})

export const projectsRouter = Router()

projectsRouter.use(requireAuth)

projectsRouter.get('/', async (req, res, next) => {
  try {
    res.json({ projects: await listProjectsForUser(req.user!) })
  } catch (error) {
    next(error)
  }
})

const epicSchema = z.object({
  epicId: z.string().trim().regex(/^\d+$/, 'Epic number must be digits only').max(20),
})

async function accessibleProjectOr404(projectId: string, user: PublicUser): Promise<Project> {
  const project = await getProjectById(projectId)
  if (!project) throw new HttpError(404, 'Project not found')
  const creatorStored = await findUserById(project.createdBy)
  const creator = creatorStored ? toPublicUser(creatorStored) : null
  const accessible =
    project.createdBy === user.id || (creator ? fdesShareTeam(user, creator) : false)
  if (!accessible) throw new HttpError(404, 'Project not found')
  return project
}

projectsRouter.put('/:id/epic', requireAuth, requireRole('fde'), async (req, res, next) => {
  try {
    const { epicId } = epicSchema.parse(req.body)
    const project = await accessibleProjectOr404(req.params.id, req.user!)
    const updated = await setProjectEpic(project.id, epicId)
    res.json({ project: updated })
  } catch (error) {
    next(error)
  }
})

const projectFileSchema = z
  .object({
    fileName: z.string().trim().min(1).max(200),
    title: z.string().trim().max(200).optional().default(''),
    // Plain text content (legacy/API clients) or base64 bytes for server-side extraction.
    content: z.string().trim().min(20).max(60000).optional(),
    contentBase64: z.string().min(1).max(30_000_000).optional(),
  })
  .refine((value) => Boolean(value.content || value.contentBase64), {
    message: 'Either content or contentBase64 is required',
  })

const SUPPORTED_FILE_EXTENSIONS = new Set([
  'md',
  'markdown',
  'txt',
  'csv',
  'json',
  'pdf',
  'docx',
  'xlsx',
  'xlsm',
  'pptx',
])

function titleFromContent(content: string, fileName: string): string {
  const heading = content
    .split('\n')
    .find((line) => line.trim().startsWith('# '))
    ?.trim()
    .replace(/^#+\s*/, '')
  if (heading) return heading.slice(0, 120)
  return (
    fileName
      .replace(/\.[^.]+$/, '')
      .replace(/[-_]+/g, ' ')
      .trim() || 'Uploaded document'
  )
}

projectsRouter.get('/:id/files', requireAuth, requireRole('fde'), async (req, res, next) => {
  try {
    const project = await accessibleProjectOr404(req.params.id, req.user!)
    res.json({ files: await listProjectFiles(project.id) })
  } catch (error) {
    next(error)
  }
})

projectsRouter.post('/:id/files', requireAuth, requireRole('fde'), async (req, res, next) => {
  try {
    const input = projectFileSchema.parse(req.body)
    const project = await accessibleProjectOr404(req.params.id, req.user!)
    let content = input.content ?? ''
    if (input.contentBase64) {
      const extension = input.fileName.split('.').pop()?.toLowerCase() ?? ''
      if (!SUPPORTED_FILE_EXTENSIONS.has(extension)) {
        throw new HttpError(
          400,
          'Unsupported file type .' +
            extension +
            '. Upload Excel (.xlsx), PDF, PowerPoint (.pptx), Word (.docx), Markdown or text files.',
        )
      }
      const buffer = Buffer.from(input.contentBase64, 'base64')
      const extracted = await extractAttachmentText(buffer, input.fileName, 60000)
      if (!extracted.text.trim()) {
        throw new HttpError(
          400,
          extracted.note ?? 'No readable text could be extracted from "' + input.fileName + '".',
        )
      }
      content = extracted.text.trim()
    }
    const trimmed = content.trim()
    if (trimmed.length < 20) {
      throw new HttpError(400, 'That file has almost no readable text.')
    }
    const file = await createProjectFile(
      project.id,
      {
        fileName: input.fileName,
        title: input.title?.trim() || titleFromContent(trimmed, input.fileName),
        content: trimmed,
      },
      req.user!.id,
    )
    res.status(201).json({ file })
  } catch (error) {
    next(error)
  }
})

projectsRouter.delete(
  '/:id/files/:fileId',
  requireAuth,
  requireRole('fde'),
  async (req, res, next) => {
    try {
      const project = await accessibleProjectOr404(req.params.id, req.user!)
      const deleted = await deleteProjectFile(project.id, req.params.fileId)
      if (!deleted) throw new HttpError(404, 'File not found')
      res.json({ ok: true })
    } catch (error) {
      next(error)
    }
  },
)

projectsRouter.post('/', requireRole('fde'), async (req, res, next) => {
  try {
    const input = createProjectSchema.parse(req.body)
    const project = await createProject(input, req.user!.id)
    res.status(201).json({ project })
  } catch (error) {
    next(error)
  }
})
