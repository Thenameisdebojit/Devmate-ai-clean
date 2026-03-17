/**
 * Sentry Edge Configuration
 * For edge runtime error tracking in Next.js
 */

import * as Sentry from '@sentry/nextjs'

Sentry.init({
  dsn: process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN,
  
  // Lower sample rate for edge functions
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.05 : 0.5,
  
  // Setting this option to true will print useful information to the console while you're setting up Sentry.
  debug: process.env.NODE_ENV === 'development',
  
  environment: process.env.NODE_ENV || 'development',
  
  // Edge-specific settings
  serverName: 'devmate-edge',
  
  // Filter out sensitive data
  beforeSend(event, hint) {
    // Remove sensitive information
    if (event.request?.headers) {
      const sensitiveHeaders = ['authorization', 'x-api-key', 'cookie']
      sensitiveHeaders.forEach(header => {
        if (event.request?.headers?.[header]) {
          event.request.headers[header] = '[Filtered]'
        }
      })
    }
    
    return event
  },
})
