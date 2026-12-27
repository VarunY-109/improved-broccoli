import bcrypt from 'bcryptjs'
import { Router } from 'express'
import { z } from 'zod'
import { requireAuth, requireRole, signToken } from '../auth'
import { HttpError } from '../errors'
import {
  AI_TOOL_LEVELS,
  PROFILE_DOMAINS,
  PROFILE_FUNCTIONS,
  PROFILE_REGIONS,
  PROFILE_SITES,
} from '../profile'
import { hitLoginRateLimit } from '../sharedState'
import { findUserByEmail, listUsersForFde, toPublicUser, updateUserProfile } from '../store'

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

export const authRouter = Router()

authRouter.post('/login', async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body)
    if (await hitLoginRateLimit((req.ip ?? 'unknown') + ':' + email.toLowerCase())) {
      throw new HttpError(429, 'Too many login attempts. Please wait and try again.')
    }
    const user = await findUserByEmail(email)
    // Same message for unknown email/wrong password either way: do not leak which one failed.
    // bcryptjs is async here so a login burst does not block the event loop.
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new HttpError(401, 'Invalid email or password')
    }
    const publicUser = toPublicUser(user)
    res.json({ token: signToken(publicUser), user: publicUser })
  } catch (error) {
    next(error)
  }
})

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user })
})

const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  title: z.string().trim().min(2).max(120),
  yearsExperience: z.number().int().min(0).max(60).nullable(),
  aiToolExperience: z.enum(AI_TOOL_LEVELS).nullable(),
  domain: z.enum(PROFILE_DOMAINS).nullable(),
  functionArea: z.enum(PROFILE_FUNCTIONS).nullable(),
  region: z.enum(PROFILE_REGIONS).nullable(),
  site: z.enum(PROFILE_SITES).nullable(),
})

authRouter.put('/profile', requireAuth, async (req, res, next) => {
  try {
    const input = profileSchema.parse(req.body)
    const updated = await updateUserProfile(req.user!.id, input)
    if (!updated) throw new HttpError(404, 'User not found')
    const user = toPublicUser(updated)
    res.json({ user, token: signToken(user) })
  } catch (error) {
    next(error)
  }
})

// FDE-only directory used for audience targeting previews and team context.
authRouter.get('/users', requireAuth, requireRole('fde'), async (_req, res, next) => {
  try {
    res.json({ users: await listUsersForFde() })
  } catch (error) {
    next(error)
  }
})

authRouter.post('/logout', requireAuth, (_req, res) => {
  res.json({ ok: true })
})
