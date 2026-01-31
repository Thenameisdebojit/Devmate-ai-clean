/**
 * Redis Cache Implementation
 * Multi-level caching with fallback to in-memory
 */

import { getRedisClient } from './RedisClient'
import { ResultCache } from '../kre/cache/ResultCache'
import { KREResponse } from '../kre/types'
import { createHash } from 'crypto'

export type CacheLayer = 'query-answer' | 'query-context' | 'search-results' | 'embeddings' | 'source-lookup'

interface CacheConfig {
  ttl: number // seconds
  compress: boolean
}

const CACHE_CONFIGS: Record<CacheLayer, CacheConfig> = {
  'query-answer': { ttl: 3600, compress: true }, // 1 hour
  'query-context': { ttl: 1800, compress: true }, // 30 minutes
  'search-results': { ttl: 900, compress: true }, // 15 minutes
  'embeddings': { ttl: 604800, compress: true }, // 7 days
  'source-lookup': { ttl: 86400, compress: false }, // 24 hours
}

export class RedisCache {
  private redis: ReturnType<typeof getRedisClient>
  private fallbackCache: ResultCache
  private compressionEnabled: boolean

  constructor() {
    this.redis = getRedisClient()
    this.fallbackCache = new ResultCache()
    this.compressionEnabled = process.env.REDIS_COMPRESSION !== 'false'
  }

  /**
   * Create cache key
   */
  private createKey(layer: CacheLayer, key: string): string {
    const hash = createHash('sha256').update(key).digest('hex').substring(0, 16)
    return `kre:cache:${layer}:${hash}`
  }

  /**
   * Compress value (simple gzip)
   */
  private async compress(value: string): Promise<string> {
    if (!this.compressionEnabled) {
      return value
    }

    try {
      const { gzip, gunzip } = await import('zlib')
      const { promisify } = await import('util')
      const gzipAsync = promisify(gzip)
      const buffer = await gzipAsync(Buffer.from(value))
      return buffer.toString('base64')
    } catch {
      return value // Fallback to uncompressed
    }
  }

  /**
   * Decompress value
   */
  private async decompress(value: string): Promise<string> {
    if (!this.compressionEnabled || !value.startsWith('gz:')) {
      return value
    }

    try {
      const { gunzip } = await import('zlib')
      const { promisify } = await import('util')
      const gunzipAsync = promisify(gunzip)
      const buffer = Buffer.from(value.substring(3), 'base64')
      const decompressed = await gunzipAsync(buffer)
      return decompressed.toString('utf-8')
    } catch {
      return value // Fallback to compressed value
    }
  }

  /**
   * Get cached value
   */
  async get<T>(layer: CacheLayer, key: string): Promise<T | null> {
    const cacheKey = this.createKey(layer, key)
    const config = CACHE_CONFIGS[layer]

    // Try Redis first
    if (this.redis.isAvailable()) {
      try {
        const value = await this.redis.get(cacheKey)
        if (value) {
          const decompressed = await this.decompress(value)
          return JSON.parse(decompressed) as T
        }
      } catch (error: any) {
        console.error('[RedisCache] Get error:', error.message)
        // Log fallback usage
        if (process.env.NODE_ENV === 'development') {
          console.warn('[RedisCache] Using in-memory fallback for get operation')
        }
      }
    } else {
      // Log fallback usage in development
      if (process.env.NODE_ENV === 'development' && layer === 'query-answer') {
        console.warn('[RedisCache] Redis unavailable, using in-memory fallback')
      }
    }

    // Fallback to in-memory cache (for KREResponse only)
    if (layer === 'query-answer' || layer === 'search-results') {
      const cached = this.fallbackCache.get(key)
      if (cached) {
        return cached as T
      }
    }

    return null
  }

  /**
   * Set cached value
   */
  async set<T>(layer: CacheLayer, key: string, value: T): Promise<boolean> {
    const cacheKey = this.createKey(layer, key)
    const config = CACHE_CONFIGS[layer]

    try {
      const serialized = JSON.stringify(value)
      const compressed = config.compress ? `gz:${await this.compress(serialized)}` : serialized

      // Try Redis first
      if (this.redis.isAvailable()) {
        const success = await this.redis.set(cacheKey, compressed, config.ttl)
        if (success) {
          return true
        }
      } else {
        // Log fallback usage in development
        if (process.env.NODE_ENV === 'development' && layer === 'query-answer') {
          console.warn('[RedisCache] Redis unavailable, using in-memory fallback for set operation')
        }
      }

      // Fallback to in-memory cache (for KREResponse only)
      if (layer === 'query-answer' || layer === 'search-results') {
        if (value && typeof value === 'object' && 'query' in value) {
          this.fallbackCache.set(key, value as KREResponse)
        }
      }

      return true
    } catch (error: any) {
      console.error('[RedisCache] Set error:', error.message)
      return false
    }
  }

  /**
   * Delete cached value
   */
  async delete(layer: CacheLayer, key: string): Promise<boolean> {
    const cacheKey = this.createKey(layer, key)

    // Delete from Redis
    if (this.redis.isAvailable()) {
      await this.redis.delete(cacheKey)
    }

    // Delete from fallback
    if (layer === 'query-answer' || layer === 'search-results') {
      this.fallbackCache.clear() // Simple clear for fallback
    }

    return true
  }

  /**
   * Clear all cache for a layer
   */
  async clearLayer(layer: CacheLayer): Promise<number> {
    if (!this.redis.isAvailable()) {
      return 0
    }

    try {
      // Note: This requires SCAN in production, simplified for now
      // In production, use Redis SCAN to find and delete keys
      return 0
    } catch (error: any) {
      console.error('[RedisCache] ClearLayer error:', error.message)
      return 0
    }
  }

  /**
   * Get cache stats
   */
  async getStats(): Promise<{
    redisAvailable: boolean
    fallbackSize: number
  }> {
    return {
      redisAvailable: this.redis.isAvailable(),
      fallbackSize: this.fallbackCache.getStats().size,
    }
  }
}

// Singleton instance
let redisCacheInstance: RedisCache | null = null

export function getRedisCache(): RedisCache {
  if (!redisCacheInstance) {
    redisCacheInstance = new RedisCache()
  }
  return redisCacheInstance
}
