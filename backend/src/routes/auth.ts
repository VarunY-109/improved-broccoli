import bcrypt from 'bcryptjs'
import { Router } from 'express'
import { z } from 'zod'
import { requireAuth, signToken } from '../auth'
import { HttpError } from '../errors'
import { hitLoginRateLimit } from '../sharedState'
import { findUserByEmail, toPublicUser } from '../store'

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

authRouter.post('/logout', requireAuth, (_req, res) => {
  res.json({ ok: true })
})
