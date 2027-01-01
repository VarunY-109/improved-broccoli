import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { ZodError } from 'zod'
import { config } from './config'
import { checkDatabase } from './db'
import { HttpError } from './errors'
import { logger } from './logger'
import { aiRouter } from './routes/ai'
import { projectsRouter } from './routes/projects'
import { mcpKeysRouter } from './routes/mcpKeys'
import { mcpRouter } from './routes/mcp'
import { adoRouter } from './routes/ado'
import { assessmentsRouter } from './routes/assessments'
import { authRouter } from './routes/auth'
import { voiceRouter } from './routes/voice'
import { pingSharedState } from './sharedState'
import type { NextFunction, Request, Response } from 'express'

export function createApp() {
  const app = express()
  // Azure Container Apps terminates TLS at its ingress; trust the first proxy
  // hop so req.ip (login rate limiting) is the real client.
  app.set('trust proxy', 1)
  app.use(helmet())
  const allowedOrigins = [
    ...new Set([config.corsOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173']),
  ]
  app.use(cors({ origin: allowedOrigins }))
  // Additional files are posted as base64 so Excel/PDF/PPTX/DOCX can be extracted server-side.
  app.use(express.json({ limit: '30mb' }))
  app.use((req: Request, res: Response, next: NextFunction) => {
    const startedAt = Date.now()
    res.on('finish', () => {
      if (req.path === '/health') return
      logger.info(
        {
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Date.now() - startedAt,
        },
        'request',
      )
    })
    next()
  })

  app.get('/health', async (_req, res) => {
    const [databaseOk, sharedStateOk] = await Promise.all([checkDatabase(), pingSharedState()])
    const healthy = databaseOk && sharedStateOk
    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'error',
      service: 'project1-backend',
      checks: {
        database: databaseOk ? 'ok' : 'error',
        sharedState: sharedStateOk ? 'ok' : 'error',
      },
    })
  })
  app.use('/api/auth', authRouter)
  app.use('/api/assessments', assessmentsRouter)
  app.use('/api/projects', projectsRouter)
  app.use('/api/mcp-keys', mcpKeysRouter)
  app.use('/api/mcp', mcpRouter)
  app.use('/api/ai', aiRouter)
  app.use('/api/ado', adoRouter)
  app.use('/api/voice', voiceRouter)

  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found' })
  })

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof ZodError) {
      res.status(400).json({ error: 'Validation failed', details: error.flatten() })
      return
    }
    if (error instanceof HttpError) {
      res.status(error.statusCode).json({ error: error.message })
      return
    }
    logger.error({ err: error }, 'unhandled error')
    res.status(500).json({ error: 'Internal server error' })
  })

  return app
}
