/**
 * Semantic Query Cache
 * Caches query results based on semantic similarity (not exact match)
 * Uses embeddings to find similar queries and reuse results
 */

import { KREResponse } from '../types'
import { BatchEmbeddingService } from '../processing/BatchEmbeddingService'
import { getRedisCache } from '../../cache/RedisCache'
import { getKREConfig } from '../config'

interface CachedQuery {
  query: string
  embedding: number[]
  response: KREResponse
  timestamp: number
}

export class SemanticQueryCache {
  private embeddingService = new BatchEmbeddingService()
  private redisCache = getRedisCache()
  private config = getKREConfig()
  private similarityThreshold = 0.85 // Minimum cosine similarity to consider queries similar
  private maxCachedQueries = 50 // Maximum cached queries per user/project

  /**
   * Find semantically similar cached query
   */
  async findSimilar(
    query: string,
    userId: string,
    projectId?: string
  ): Promise<KREResponse | null> {
    try {
      // Generate embedding for current query
      const embedding = await this.embeddingService.generateEmbedding(query)
      
      // Get cache key prefix
      const cachePrefix = this.getCachePrefix(userId, projectId)
      
      // Get all cached queries for this user/project
      const cachedQueries = await this.getCachedQueries(cachePrefix)
      
      if (cachedQueries.length === 0) {
        return null
      }

      // Find most similar query
      let bestMatch: CachedQuery | null = null
      let bestSimilarity = 0

      for (const cached of cachedQueries) {
        const similarity = this.cosineSimilarity(embedding, cached.embedding)
        
        if (similarity > bestSimilarity && similarity >= this.similarityThreshold) {
          bestSimilarity = similarity
          bestMatch = cached
        }
      }

      if (bestMatch) {
        console.log('[SemanticQueryCache] Found similar query:', {
          originalQuery: query.substring(0, 50),
          cachedQuery: bestMatch.query.substring(0, 50),
          similarity: bestSimilarity.toFixed(3),
        })
        return bestMatch.response
      }

      return null
    } catch (error: any) {
      console.error('[SemanticQueryCache] Error finding similar query:', error)
      return null
    }
  }

  /**
   * Cache query result with semantic key
   */
  async cache(
    query: string,
    response: KREResponse,
    userId: string,
    projectId?: string
  ): Promise<void> {
    try {
      // Generate embedding for query
      const queryEmbedding = await this.embeddingService.generateEmbedding(query)
      
      // Create cache entry
      const cacheEntry: CachedQuery = {
        query,
        embedding: queryEmbedding,
        response,
        timestamp: Date.now(),
      }

      // Store in Redis with TTL
      const cacheKey = this.getCacheKey(query, userId, projectId)
      await this.redisCache.set(
        'query-answer', // Use existing layer (1 hour TTL)
        cacheKey,
        cacheEntry
      )

      // Store query key in a simple set for lookup (limit size)
      const cachePrefix = this.getCachePrefix(userId, projectId)
      const indexKey = `${cachePrefix}:index`
      
      // Get current index
      const currentIndex = await this.getIndex(indexKey)
      
      // Add new entry
      currentIndex.push(cacheKey)
      
      // Limit size
      if (currentIndex.length > this.maxCachedQueries) {
        // Remove oldest entries
        const toRemove = currentIndex.splice(0, currentIndex.length - this.maxCachedQueries)
        for (const key of toRemove) {
          await this.redisCache.delete('query-answer', key)
        }
      }
      
      // Store updated index
      await this.setIndex(indexKey, currentIndex)
    } catch (error: any) {
      console.error('[SemanticQueryCache] Error caching query:', error)
      // Don't throw - caching is best effort
    }
  }

  /**
   * Get cache prefix for user/project
   */
  private getCachePrefix(userId: string, projectId?: string): string {
    return `kre:semantic-cache:${userId}:${projectId || 'none'}`
  }

  /**
   * Get cache key for specific query
   */
  private getCacheKey(query: string, userId: string, projectId?: string): string {
    // Use hash of query for key (not exact query to save space)
    const queryHash = this.hashQuery(query)
    return `${this.getCachePrefix(userId, projectId)}:${queryHash}`
  }

  /**
   * Get all cached queries for user/project
   */
  private async getCachedQueries(cachePrefix: string): Promise<CachedQuery[]> {
    try {
      const indexKey = `${cachePrefix}:index`
      const cacheKeys = await this.getIndex(indexKey)
      
      if (cacheKeys.length === 0) {
        return []
      }

      // Fetch all cached entries
      const cachedEntries: CachedQuery[] = []
      for (const key of cacheKeys) {
        const entry = await this.redisCache.get<CachedQuery>('query-answer', key)
        if (entry && 'embedding' in entry && Array.isArray(entry.embedding)) {
          // Check if expired
          const age = Date.now() - entry.timestamp
          if (age < this.config.cacheTTL * 1000) {
            cachedEntries.push(entry as CachedQuery)
          }
        }
      }

      return cachedEntries
    } catch (error: any) {
      console.error('[SemanticQueryCache] Error getting cached queries:', error)
      return []
    }
  }

  /**
   * Get index of cached query keys
   */
  private async getIndex(indexKey: string): Promise<string[]> {
    try {
      const index = await this.redisCache.get<string[]>('query-answer', indexKey)
      return index || []
    } catch {
      return []
    }
  }

  /**
   * Set index of cached query keys
   */
  private async setIndex(indexKey: string, keys: string[]): Promise<void> {
    try {
      await this.redisCache.set('query-answer', indexKey, keys)
    } catch (error: any) {
      console.error('[SemanticQueryCache] Error setting index:', error)
    }
  }

  /**
   * Calculate cosine similarity between two vectors
   */
  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) {
      return 0
    }

    let dotProduct = 0
    let normA = 0
    let normB = 0

    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i]
      normA += a[i] * a[i]
      normB += b[i] * b[i]
    }

    const denominator = Math.sqrt(normA) * Math.sqrt(normB)
    if (denominator === 0) {
      return 0
    }

    return dotProduct / denominator
  }

  /**
   * Hash query string (simple hash for cache key)
   */
  private hashQuery(query: string): string {
    let hash = 0
    for (let i = 0; i < query.length; i++) {
      const char = query.charCodeAt(i)
      hash = ((hash << 5) - hash) + char
      hash = hash & hash // Convert to 32-bit integer
    }
    return Math.abs(hash).toString(36)
  }
}
