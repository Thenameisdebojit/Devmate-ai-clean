/**
 * Result Cache
 * In-memory LRU cache for KRE query results
 */

import { KREResponse } from '../types'
import { getKREConfig } from '../config'

interface CacheEntry {
  response: KREResponse
  timestamp: number
}

export class ResultCache {
  private cache: Map<string, CacheEntry> = new Map()
  private config = getKREConfig()
  private maxSize = 100 // Maximum cache entries

  /**
   * Get cached result
   */
  get(key: string): KREResponse | null {
    const entry = this.cache.get(key)

    if (!entry) {
      return null
    }

    // Check if expired
    const age = Date.now() - entry.timestamp
    if (age > this.config.cacheTTL * 1000) {
      this.cache.delete(key)
      return null
    }

    return entry.response
  }

  /**
   * Set cached result
   */
  set(key: string, response: KREResponse): void {
    // Evict oldest entries if cache is full
    if (this.cache.size >= this.maxSize) {
      this.evictOldest()
    }

    this.cache.set(key, {
      response,
      timestamp: Date.now(),
    })
  }

  /**
   * Clear cache
   */
  clear(): void {
    this.cache.clear()
  }

  /**
   * Get cache stats
   */
  getStats(): { size: number; maxSize: number; hitRate?: number } {
    return {
      size: this.cache.size,
      maxSize: this.maxSize,
    }
  }

  /**
   * Evict oldest entry (LRU)
   */
  private evictOldest(): void {
    let oldestKey: string | null = null
    let oldestTime = Infinity

    for (const [key, entry] of this.cache.entries()) {
      if (entry.timestamp < oldestTime) {
        oldestTime = entry.timestamp
        oldestKey = key
      }
    }

    if (oldestKey) {
      this.cache.delete(oldestKey)
    }
  }
}
