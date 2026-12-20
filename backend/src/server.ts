import { createServer } from 'node:http'
import { createApp } from './app'
import { config } from './config'
import { closeDatabase, initDatabase } from './db'
import { logger } from './logger'
import { closeSharedState, initSharedState } from './sharedState'
import { seedDatabase } from './store'
import { attachVoiceWebSocketServer } from './voice/geminiBridge'

async function main(): Promise<void> {
  await initDatabase()
  await initSharedState()
  await seedDatabase()

  const server = createServer(createApp())
  const webSocketServer = attachVoiceWebSocketServer(server)
  server.listen(config.port, () => {
    logger.info({ port: config.port }, 'project1-backend listening')
  })

  // Container Apps sends SIGTERM on scale-in/revision rollout: stop taking
  // new work, let in-flight requests finish, then release DB/Redis.
  let shuttingDown = false
  const shutdown = (signal: string) => {
    if (shuttingDown) return
    shuttingDown = true
    logger.info({ signal }, 'shutting down')
    const forceTimer = setTimeout(() => process.exit(1), 25_000)
    forceTimer.unref()
    webSocketServer.close()
    server.close(async () => {
      clearTimeout(forceTimer)
      await closeSharedState().catch(() => undefined)
      await closeDatabase().catch(() => undefined)
      process.exit(0)
    })
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'))
  process.on('SIGINT', () => shutdown('SIGINT'))
}

main().catch((error) => {
  logger.fatal({ err: error }, 'failed to start')
  process.exit(1)
})
