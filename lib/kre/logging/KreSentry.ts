/**
 * KRE Sentry Helper
 *
 * Minimal Sentry wrapper used by General-domain KRE code paths.
 * Uses @sentry/node directly so it does not interfere with other
 * Next.js domains or routing behavior.
 */

let sentry: typeof import('@sentry/node') | null = null
let sentryInitialized = false

function ensureSentry() {
  if (sentryInitialized) return

  const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN
  if (!dsn) {
    return
  }

  try {
    // Lazy require to avoid impacting environments where Sentry is not installed.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('@sentry/node') as typeof import('@sentry/node')
    mod.init({
      dsn,
      tracesSampleRate: 0.1,
      environment: process.env.NODE_ENV || 'development',
    })
    sentry = mod
    sentryInitialized = true
  } catch (error) {
    console.error('[KRE-Sentry] Failed to initialize Sentry:', (error as any)?.message || error)
  }
}

export function captureKreException(error: any, context?: Record<string, any>) {
  ensureSentry()
  if (!sentry) return

  sentry.withScope((scope) => {
    scope.setTag('component', 'kre')
    scope.setTag('domain', 'general')
    if (context) {
      Object.entries(context).forEach(([key, value]) => {
        scope.setExtra(key, value as any)
      })
    }
    sentry!.captureException(error)
  })
}

