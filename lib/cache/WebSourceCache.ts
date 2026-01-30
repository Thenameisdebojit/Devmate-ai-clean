/**
 * Web Source Cache
 * Caches web sources with automatic expiration
 */

import { getRedisCache } from './RedisCache'
import { createHash } from 'crypto'

export interface CachedWebSource {
  url: string
  content: string
  metadata: {
    contentType?: string
    contentLength: number
    fetchedAt: string
  }
}

export class WebSourceCache {
  private redisCache = getRedisCache()

  /**
   * Create cache key from URL
   */
  private createKey(url: string): string {
    const hash = createHash('sha256').update(url).digest('hex').substring(0, 16)
    return `web:source:${hash}`
  }

  /**
   * Get cached web source
   */
  async get(url: string): Promise<CachedWebSource | null> {
    const key = this.createKey(url)
    return await this.redisCache.get<CachedWebSource>('source-lookup', key)
  }

  /**
   * Cache web source
   */
  async set(url: string, source: CachedWebSource): Promise<boolean> {
    const key = this.createKey(url)
    return await this.redisCache.set('source-lookup', key, source)
  }

  /**
   * Check if source is cached
   */
  async has(url: string): Promise<boolean> {
    const cached = await this.get(url)
    return cached !== null
  }

  /**
   * Delete cached source
   */
  async delete(url: string): Promise<boolean> {
    const key = this.createKey(url)
    return await this.redisCache.delete('source-lookup', key)
  }
}
