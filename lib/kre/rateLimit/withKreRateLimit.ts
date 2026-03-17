/**
 * General-domain KRE rate limiting wrapper for Next.js route handlers.
 *
 * This wrapper is ONLY intended for KRE General-domain API routes under
 * `app/api/kre/**`. It uses `checkKreRateLimit` and ensures that limits
 * are scoped by user or IP, without impacting other domains.
 */

import { NextRequest, NextResponse } from 'next/server'
import { checkKreRateLimit, KreRateLimitTier } from './RateLimiter'

export interface KreRateLimitedHandlerOptions {
  /**
   * Human-readable endpoint identifier (e.g. "kre-search", "kre-search-stream").
   * Used only for logging/metrics and not part of the rate limit key.
   */
  endpoint: string
}

type NextRouteHandler = (req: NextRequest) => Promise<NextResponse> | NextResponse

export function withKreRateLimit(
  handler: NextRouteHandler,
  options: KreRateLimitedHandlerOptions
): NextRouteHandler {
  return async function rateLimitedHandler(req: NextRequest): Promise<NextResponse> {
    try {
      const headers = req.headers

      // Identify the caller. Prefer authenticated user id if the upstream code
      // has already attached it as a header; otherwise fall back to IP. We are
      // careful not to rely on any non-KRE domain state here.
      const userIdHeader = headers.get('x-user-id')
      const ipHeader = headers.get('x-forwarded-for') || headers.get('x-real-ip')
      const identifier = userIdHeader || ipHeader || 'anonymous'

      // Basic tier selection heuristic – can later be expanded to read from
      // user profile or settings, but we keep it purely KRE/General scoped.
      let tier: KreRateLimitTier = 'anonymous'

      if (userIdHeader) {
        // Default all authenticated users to the `free` tier unless a higher
        // tier is set via environment or a future KRE-specific config.
        tier = 'free'
      }

      const result = await checkKreRateLimit(identifier, tier)

      if (!result.allowed) {
        return NextResponse.json(
          {
            error: 'Rate limit exceeded for General KRE. Please try again later.',
            retryAfter: result.resetAt,
          },
          {
            status: 429,
            headers: {
              'Retry-After': Math.ceil((result.resetAt - Date.now()) / 1000).toString(),
              'X-RateLimit-Limit': result.remaining.toString(),
            },
          }
        )
      }

      // Attach basic rate limit headers for observability.
      const response = await handler(req)
      response.headers.set('X-RateLimit-Remaining', result.remaining.toString())
      response.headers.set('X-RateLimit-Reset', result.resetAt.toString())
      return response
    } catch (error: any) {
      // Return JSON so client never gets HTML 500; do not re-call handler (it would throw again).
      console.error(
        `[KRE-RateLimit] Unexpected error in withKreRateLimit for ${options.endpoint}:`,
        error?.message || error
      )
      const message = error?.message || 'Request failed'
      const status = /not authenticated|401/i.test(message) ? 401
        : /no ai models|OPENAI_API_KEY|GEMINI_API_KEY|ANTHROPIC_API_KEY|disabled|503/i.test(message) ? 503
        : 500
      const res = NextResponse.json({ error: message }, { status })
      res.headers.set('Content-Type', 'application/json')
      return res
    }
  }
}

