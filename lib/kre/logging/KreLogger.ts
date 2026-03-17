/**
 * KRE Structured Logger
 *
 * Lightweight JSON logger used by General-domain KRE components.
 * Other domains may continue using their own logging mechanisms.
 */

type KreLogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface KreLogContext {
  component?: string
  endpoint?: string
  userId?: string
  queryHash?: string
  projectId?: string
  [key: string]: any
}

function log(level: KreLogLevel, message: string, context: KreLogContext = {}) {
  const payload = {
    ts: new Date().toISOString(),
    level,
    message,
    ...context,
  }

  // Use console methods so logs remain compatible with existing infra.
  switch (level) {
    case 'debug':
      console.debug(JSON.stringify(payload))
      break
    case 'info':
      console.info(JSON.stringify(payload))
      break
    case 'warn':
      console.warn(JSON.stringify(payload))
      break
    case 'error':
      console.error(JSON.stringify(payload))
      break
  }
}

export const KreLogger = {
  debug(message: string, context?: KreLogContext) {
    log('debug', message, context)
  },
  info(message: string, context?: KreLogContext) {
    log('info', message, context)
  },
  warn(message: string, context?: KreLogContext) {
    log('warn', message, context)
  },
  error(message: string, context?: KreLogContext) {
    log('error', message, context)
  },
}

