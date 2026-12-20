import pino from 'pino'

// Structured JSON logs on stdout: Azure Container Apps ships stdout to
// Log Analytics / Application Insights with no extra plumbing.
export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  base: { service: 'project1-backend' },
  timestamp: true,
})
