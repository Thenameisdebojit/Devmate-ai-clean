/**
 * Sentry Server Configuration
 * For server-side error tracking in Next.js
 */

import * as Sentry from '@sentry/nextjs'

Sentry.init({
  dsn: process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN,
  
  // Adjust this value in production, or use tracesSampler for greater control
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
  
  // Setting this option to true will print useful information to the console while you're setting up Sentry.
  debug: process.env.NODE_ENV === 'development',
  
  environment: process.env.NODE_ENV || 'development',
  
  // Server-side specific settings
  serverName: process.env.SERVER_NAME || 'devmate-server',
  
  // Filter out sensitive data
  beforeSend(event, hint) {
    // Remove sensitive information from event
    if (event.request) {
      // Remove API keys from headers
      if (event.request.headers) {
        const sensitiveHeaders = ['authorization', 'x-api-key', 'cookie']
        sensitiveHeaders.forEach(header => {
          if (event.request?.headers?.[header]) {
            event.request.headers[header] = '[Filtered]'
          }
        })
      }
    }
    
    return event
  },
  
  // Ignore certain errors
  ignoreErrors: [
    // Network errors
    'NetworkError',
    'Network request failed',
    // Browser extensions
    'ResizeObserver loop limit exceeded',
    // Known non-critical errors
    'Non-Error promise rejection captured',
  ],
})
