import { Router } from 'express'
import { z } from 'zod'
import { requireAuth, requireRole } from '../auth'
import { HttpError } from '../errors'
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
  epicId: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Epic number must be digits only')
    .max(20),
})

async function accessibleProjectOr404(
  projectId: string,
  user: PublicUser,
): Promise<Project> {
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

const projectFileSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  title: z.string().trim().max(200).optional().default(''),
  content: z.string().trim().min(20).max(60000),
})

projectsRouter.get(
  '/:id/files',
  requireAuth,
  requireRole('fde'),
  async (req, res, next) => {
    try {
      const project = await accessibleProjectOr404(req.params.id, req.user!)
      res.json({ files: await listProjectFiles(project.id) })
    } catch (error) {
      next(error)
    }
  },
)

projectsRouter.post(
  '/:id/files',
  requireAuth,
  requireRole('fde'),
  async (req, res, next) => {
    try {
      const input = projectFileSchema.parse(req.body)
      const project = await accessibleProjectOr404(req.params.id, req.user!)
      const file = await createProjectFile(project.id, input, req.user!.id)
      res.status(201).json({ file })
    } catch (error) {
      next(error)
    }
  },
)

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
