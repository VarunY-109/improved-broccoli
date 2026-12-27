import { Router } from 'express'
import { z } from 'zod'
import { requireAuth, requireRole } from '../auth'
import { createProject, listProjectsForUser } from '../store'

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

projectsRouter.post('/', requireRole('fde'), async (req, res, next) => {
  try {
    const input = createProjectSchema.parse(req.body)
    const project = await createProject(input, req.user!.id)
    res.status(201).json({ project })
  } catch (error) {
    next(error)
  }
})
