/**
 * BM25 Retriever for KRE General Domain
 * Keyword-based search using Elasticsearch
 */

import { getElasticsearchClient } from '../search/ElasticsearchClient'
import { ContextChunk } from '../types'

export class BM25Retriever {
  private client = getElasticsearchClient()
  private initialized = false

  /**
   * Initialize retriever (ensure Elasticsearch is available)
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return
    }

    try {
      const isHealthy = await this.client.healthCheck()
      if (!isHealthy) {
        throw new Error('Elasticsearch is not healthy')
      }
      this.initialized = true
      console.log('[BM25Retriever] Initialized')
    } catch (error: any) {
      console.warn('[BM25Retriever] Initialization failed, BM25 search will be unavailable:', error.message)
      this.initialized = false
    }
  }

  /**
   * Retrieve documents using BM25 keyword search
   * Only searches General domain documents
   */
  async retrieve(
    query: string,
    options: {
      limit?: number
      userId?: string
      groupIds?: string[]
    } = {}
  ): Promise<ContextChunk[]> {
    // Try to initialize if not already done
    if (!this.initialized) {
      await this.initialize()
    }

    // If still not initialized, return empty results (graceful degradation)
    if (!this.initialized) {
      console.warn('[BM25Retriever] Elasticsearch unavailable, returning empty results')
      return []
    }

    try {
      const limit = options.limit || 20

      // Search Elasticsearch
      const results = await this.client.search(query, {
        limit,
        userId: options.userId,
        groupIds: options.groupIds,
      })

      // Convert to ContextChunk format
      const chunks: ContextChunk[] = results.map((result, index) => ({
        content: result.content,
        source: 'kb' as const, // BM25 is treated as KB source
        url: result.url,
        confidence: Math.min(result.score / 10, 1.0), // Normalize score to 0-1
        modality: 'text' as const,
        metadata: {
          title: result.title,
          url: result.url,
          authorityScore: result.authorityScore,
          publishedAt: result.publishedDate ? new Date(result.publishedDate) : undefined,
          chunkId: result.id,
          domain: 'general', // Enforce domain isolation
          source: 'bm25',
          relevanceScore: result.score,
        },
      }))

      console.log('[BM25Retriever] Retrieved', chunks.length, 'chunks for query:', query.substring(0, 50))

      return chunks
    } catch (error: any) {
      console.error('[BM25Retriever] Retrieval failed:', error.message)
      // Return empty results on error (graceful degradation)
      return []
    }
  }

  /**
   * Check if BM25 retriever is available
   */
  async isAvailable(): Promise<boolean> {
    try {
      if (!this.initialized) {
        await this.initialize()
      }
      return this.initialized && (await this.client.healthCheck())
    } catch {
      return false
    }
  }
}
