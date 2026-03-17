/**
 * Embedding Cache for KRE General Domain
 * Caches embeddings in Redis to avoid recomputation
 */

import { getRedisCache } from '@/lib/cache/RedisCache'
import { createHash } from 'crypto'

export class EmbeddingCache {
  private redisCache = getRedisCache()
  private ttl: number = 30 * 24 * 60 * 60 // 30 days

  /**
   * Get embedding from cache
   */
  async get(text: string): Promise<number[] | null> {
    try {
      const key = this.createKey(text)
      // Use kre-general- prefix for domain isolation
      const isolatedKey = `kre-general:embedding:${key}`
      const cached = await this.redisCache.get<number[]>('embeddings', isolatedKey)
      
      if (cached) {
        return cached
      }
      
      return null
    } catch (error) {
      // Cache miss or error, return null
      return null
    }
  }

  /**
   * Set embedding in cache with 30-day TTL
   */
  async set(text: string, embedding: number[]): Promise<void> {
    try {
      const key = this.createKey(text)
      // Use kre-general- prefix for domain isolation
      const isolatedKey = `kre-general:embedding:${key}`
      await this.redisCache.set('embeddings', isolatedKey, embedding, this.ttl)
    } catch (error) {
      // Cache set failed, continue without caching
      console.warn('[EmbeddingCache] Failed to cache embedding:', error)
    }
  }

  /**
   * Create cache key from text (SHA-256 hash)
   */
  private createKey(text: string): string {
    const hash = createHash('sha256').update(text).digest('hex')
    return hash
  }

  /**
   * Clear cache (for testing)
   */
  async clear(): Promise<void> {
    // Note: This would require pattern-based deletion in Redis
    // For now, just log
    console.log('[EmbeddingCache] Clear cache requested (not implemented)')
  }
}
