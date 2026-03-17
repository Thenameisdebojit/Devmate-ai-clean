/**
 * KRE HTTP Security Helpers
 *
 * These helpers are scoped for use in KRE General-domain routes only and
 * provide a small, opinionated set of HTTP headers to harden responses.
 * They DO NOT modify behavior for other domains or routes.
 */

import { NextResponse } from 'next/server'

export function applyKreSecurityHeaders(response: NextResponse): NextResponse {
  // Ensure responses from KRE APIs are never cached by intermediaries.
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate')
  response.headers.set('Pragma', 'no-cache')

  // Extra safety to prevent MIME sniffing on JSON/SSE responses.
  response.headers.set('X-Content-Type-Options', 'nosniff')

  return response
}

