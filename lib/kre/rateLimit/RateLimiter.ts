/**
 * KRE Rate Limiter (General domain only)
 *
 * Lightweight sliding-window / token-bucket style rate limiter backed by Redis.
 * Keys are prefixed with `kre-general:ratelimit:` and are always scoped to the
 * General domain so other domains are never affected.
 */

import { getRedisClient } from '@/lib/cache/RedisClient'

export type KreRateLimitTier = 'free' | 'pro' | 'enterprise' | 'anonymous'

export interface KreRateLimitConfig {
  maxRequests: number
  windowSeconds: number
}

export interface KreRateLimitResult {
  allowed: boolean
  remaining: number
  resetAt: number
}

const TIER_CONFIG: Record<KreRateLimitTier, KreRateLimitConfig> = {
  free: {
    maxRequests: 10,
    windowSeconds: 60,
  },
  pro: {
    maxRequests: 100,
    windowSeconds: 60,
  },
  enterprise: {
    maxRequests: 1000,
    windowSeconds: 60,
  },
  anonymous: {
    maxRequests: 5,
    windowSeconds: 60,
  },
}

/**
 * Compute KRE General-domain rate limit key.
 */
function buildKey(identifier: string, tier: KreRateLimitTier): string {
  // Explicitly scope to General KRE so other domains are never impacted.
  return `kre-general:ratelimit:${tier}:${identifier}`
}

/**
 * Apply a simple fixed-window counter using Redis INCR + EXPIRE.
 *
 * - First request creates the key with TTL = window.
 * - Subsequent requests increment the counter until TTL expires.
 * - Once the count exceeds maxRequests, further calls are rejected.
 */
export async function checkKreRateLimit(
  identifier: string,
  tier: KreRateLimitTier
): Promise<KreRateLimitResult> {
  const redis = getRedisClient()
  const client = redis.getClient()

  // If Redis is unavailable, fail open – other safety mechanisms (global infra)
  // will still protect the system. This keeps KRE behavior robust in dev.
  if (!client) {
    return {
      allowed: true,
      remaining: Number.MAX_SAFE_INTEGER,
      resetAt: Date.now() + 60_000,
    }
  }

  const config = TIER_CONFIG[tier]
  const key = buildKey(identifier, tier)

  // Use a Lua script-like sequence without actually requiring Lua:
  // 1. INCR key
  // 2. If new value === 1, set EXPIRE
  // 3. Read TTL for reset calculation
  const now = Date.now()

  let currentCount = 0
  try {
    currentCount = await client.incr(key)
  } catch (error: any) {
    console.error('[KRE-RateLimit] Redis INCR error:', error?.message || error)
    return {
      allowed: true,
      remaining: Number.MAX_SAFE_INTEGER,
      resetAt: now + config.windowSeconds * 1000,
    }
  }

  if (currentCount === 1) {
    try {
      await client.expire(key, config.windowSeconds)
    } catch (error: any) {
      console.error('[KRE-RateLimit] Redis EXPIRE error:', error?.message || error)
    }
  }

  let ttlSeconds = config.windowSeconds
  try {
    ttlSeconds = await client.ttl(key)
  } catch {
    // ignore TTL errors; fall back to configured window
  }

  const allowed = currentCount <= config.maxRequests
  const remaining = Math.max(config.maxRequests - currentCount, 0)
  const resetAt = now + Math.max(ttlSeconds, 0) * 1000

  return {
    allowed,
    remaining,
    resetAt,
  }
}

