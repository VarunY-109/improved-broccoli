import { randomBytes } from 'node:crypto'
import Redis from 'ioredis'
import type { StoryDesign } from './ado/types'
import { config } from './config'
import { logger } from './logger'

// Shared, replica-safe state. With REDIS_URL set (Azure Cache in production)
// tickets/rate-limits/caches live in Redis so any backend replica can serve
// any request; without it, a bounded in-memory implementation keeps local
// single-instance development working unchanged.

export interface VoiceTicketRecord {
  sessionId: string
  smeId: string
}

let redis: Redis | null = null
let redisReady = false

const memoryTickets = new Map<string, VoiceTicketRecord & { expiresAt: number }>()
const memoryRateLimits = new Map<string, { count: number; windowStart: number }>()
const memoryDesignCache = new Map<string, { value: StoryDesign | null; expiresAt: number }>()

const LOGIN_RATE_LIMIT = 10
const LOGIN_RATE_WINDOW_SECONDS = 15 * 60
const DESIGN_CACHE_TTL_SECONDS = 600

export async function initSharedState(): Promise<void> {
  if (!config.redisUrl) {
    logger.warn('REDIS_URL not set; using in-memory shared state (single instance only)')
    return
  }
  const client = new Redis(config.redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    connectTimeout: 3000,
  })
  client.on('error', (error) => {
    logger.error({ err: error }, 'redis connection error')
  })
  try {
    await client.connect()
    await client.ping()
    redis = client
    redisReady = true
    logger.info('shared state using Redis')
  } catch (error) {
    logger.warn({ err: error }, 'redis unavailable; falling back to in-memory shared state')
    client.disconnect()
  }
}

export function isRedisReady(): boolean {
  return redisReady
}

export async function pingSharedState(): Promise<boolean> {
  if (!redisReady || !redis) return true
  try {
    return (await redis.ping()) === 'PONG'
  } catch {
    return false
  }
}

export async function closeSharedState(): Promise<void> {
  if (redis) {
    redis.disconnect()
    redis = null
    redisReady = false
  }
}

export async function createVoiceTicket(sessionId: string, smeId: string): Promise<string> {
  const ticket = randomBytes(24).toString('hex')
  if (redisReady && redis) {
    await redis.setex(
      'voice-ticket:' + ticket,
      60,
      JSON.stringify({ sessionId, smeId } satisfies VoiceTicketRecord),
    )
    return ticket
  }
  memoryTickets.set(ticket, { sessionId, smeId, expiresAt: Date.now() + 60_000 })
  return ticket
}

export async function consumeVoiceTicket(ticket: string): Promise<VoiceTicketRecord | null> {
  if (!ticket) return null
  if (redisReady && redis) {
    const raw = await redis.getdel('voice-ticket:' + ticket).catch(() => null)
    if (!raw) return null
    try {
      const parsed = JSON.parse(raw) as VoiceTicketRecord
      return parsed.sessionId && parsed.smeId ? parsed : null
    } catch {
      return null
    }
  }
  const record = memoryTickets.get(ticket)
  memoryTickets.delete(ticket)
  if (!record || record.expiresAt < Date.now()) return null
  return { sessionId: record.sessionId, smeId: record.smeId }
}

/** Fixed-window login throttle: returns true when the limit is exceeded. */
export async function hitLoginRateLimit(key: string): Promise<boolean> {
  if (redisReady && redis) {
    const redisKey = 'rate-limit:login:' + key
    const count = await redis.incr(redisKey).catch(() => 0)
    if (count === 1) {
      await redis.expire(redisKey, LOGIN_RATE_WINDOW_SECONDS).catch(() => undefined)
    }
    return count > LOGIN_RATE_LIMIT
  }
  const now = Date.now()
  const windowMs = LOGIN_RATE_WINDOW_SECONDS * 1000
  const current = memoryRateLimits.get(key)
  if (!current || now - current.windowStart >= windowMs) {
    memoryRateLimits.set(key, { count: 1, windowStart: now })
    return false
  }
  current.count += 1
  return current.count > LOGIN_RATE_LIMIT
}

export async function getCachedStoryDesign(
  assessmentId: string,
): Promise<StoryDesign | null | undefined> {
  if (redisReady && redis) {
    const raw = await redis.get('design-cache:' + assessmentId).catch(() => null)
    if (raw === null) return undefined
    return raw === 'null' ? null : (JSON.parse(raw) as StoryDesign)
  }
  const entry = memoryDesignCache.get(assessmentId)
  if (!entry) return undefined
  if (entry.expiresAt < Date.now()) {
    memoryDesignCache.delete(assessmentId)
    return undefined
  }
  return entry.value
}

export async function setCachedStoryDesign(
  assessmentId: string,
  design: StoryDesign | null,
): Promise<void> {
  if (redisReady && redis) {
    await redis
      .setex(
        'design-cache:' + assessmentId,
        DESIGN_CACHE_TTL_SECONDS,
        design ? JSON.stringify(design) : 'null',
      )
      .catch(() => undefined)
    return
  }
  if (memoryDesignCache.size >= 200) {
    const oldest = memoryDesignCache.keys().next().value
    if (oldest) memoryDesignCache.delete(oldest)
  }
  memoryDesignCache.set(assessmentId, {
    value: design,
    expiresAt: Date.now() + DESIGN_CACHE_TTL_SECONDS * 1000,
  })
}
