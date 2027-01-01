import { Router } from 'express'
import { z } from 'zod'
import { requireAuth } from '../auth'
import { createMcpKey, listMcpKeysForUser, revokeMcpKey } from '../store'

const createKeySchema = z.object({
  name: z.string().trim().min(2).max(80),
})

export const mcpKeysRouter = Router()

mcpKeysRouter.use(requireAuth)

mcpKeysRouter.get('/', async (req, res, next) => {
  try {
    res.json({ keys: await listMcpKeysForUser(req.user!.id) })
  } catch (error) {
    next(error)
  }
})

mcpKeysRouter.post('/', async (req, res, next) => {
  try {
    const { name } = createKeySchema.parse(req.body)
    const created = await createMcpKey(req.user!.id, name)
    res.status(201).json(created)
  } catch (error) {
    next(error)
  }
})

mcpKeysRouter.delete('/:id', async (req, res, next) => {
  try {
    const revoked = await revokeMcpKey(req.user!.id, req.params.id)
    res.json({ ok: true, revoked })
  } catch (error) {
    next(error)
  }
})
