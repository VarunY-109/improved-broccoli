import { Router } from 'express'
import { z } from 'zod'
import { requireAuth, requireRole } from '../auth'
import { HttpError } from '../errors'
import { fdesShareTeam } from '../profile'
import {
  createProject,
  findUserById,
  getProjectById,
  listProjectsForUser,
  setProjectEpic,
  toPublicUser,
} from '../store'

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

projectsRouter.put('/:id/epic', requireAuth, requireRole('fde'), async (req, res, next) => {
  try {
    const { epicId } = epicSchema.parse(req.body)
    const project = await getProjectById(req.params.id)
    if (!project) throw new HttpError(404, 'Project not found')
    const creatorStored = await findUserById(project.createdBy)
    const creator = creatorStored ? toPublicUser(creatorStored) : null
    const accessible =
      project.createdBy === req.user!.id ||
      (creator ? fdesShareTeam(req.user!, creator) : false)
    if (!accessible) throw new HttpError(404, 'Project not found')
    const updated = await setProjectEpic(project.id, epicId)
    res.json({ project: updated })
  } catch (error) {
    next(error)
  }
})

projectsRouter.post('/', requireRole('fde'), async (req, res, next) => {
  try {
    const input = createProjectSchema.parse(req.body)
    const project = await createProject(input, req.user!.id)
    res.status(201).json({ project })
  } catch (error) {
    next(error)
  }
})
