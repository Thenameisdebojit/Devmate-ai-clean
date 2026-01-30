/**
 * KRE Engine - Main entry point
 * Orchestrates query normalization, retrieval, ranking, and output
 */

import { KREResponse, NormalizedQuery, ContextChunk } from './types'
import { getKREConfig } from './config'
import { QueryNormalizer } from './QueryNormalizer'
import { RetrievalOrchestrator } from './RetrievalOrchestrator'
import { ResultNormalizer } from './normalizers/ResultNormalizer'
import { RankingEngine } from './ranking/RankingEngine'
import { ResultCache } from './cache/ResultCache'
import { ContextBuilder } from './context/ContextBuilder'
import { BuiltContext } from './context/types'

export class KREEngine {
  private queryNormalizer: QueryNormalizer
  private orchestrator: RetrievalOrchestrator
  private resultNormalizer: ResultNormalizer
  private rankingEngine: RankingEngine
  private contextBuilder: ContextBuilder
  private groundedGenerator: GroundedGenerator
  private cache: ResultCache
  private config = getKREConfig()

  constructor() {
    this.queryNormalizer = new QueryNormalizer()
    this.orchestrator = new RetrievalOrchestrator()
    this.resultNormalizer = new ResultNormalizer()
    this.rankingEngine = new RankingEngine()
    this.contextBuilder = new ContextBuilder()
    this.groundedGenerator = new GroundedGenerator()
    this.cache = new ResultCache()
  }

  /**
   * Main search method
   */
  async search(
    query: string,
    options: {
      userId: string
      groupIds?: string[]
      projectId?: string
    }
  ): Promise<KREResponse> {
    const startTime = Date.now()

    // Check cache first
    const cacheKey = this.createCacheKey(query, options)
    const cached = this.cache.get(cacheKey)
    if (cached) {
      console.log('[KREEngine] Returning cached result')
      return cached
    }

    // Check if KRE is enabled
    if (!this.config.enabled) {
      return this.createEmptyResponse(query, 'KRE is disabled')
    }

    try {
      // 1. Normalize query
      const normalizedQuery = await this.queryNormalizer.normalize(query)

      // 2. Retrieve from all sources (parallel)
      const retrievalResults = await this.orchestrator.retrieve(query, normalizedQuery, options)

      // 3. Normalize results
      const allChunks = this.resultNormalizer.normalize(retrievalResults)

      // 4. Initial ranking (before context building)
      const rankedChunks = this.rankingEngine.rank(allChunks, normalizedQuery, {
        projectId: options.projectId,
      })

      // 6. Build context (Phase 2: Context Builder)
      const builtContext = await this.contextBuilder.build(rankedChunks, normalizedQuery, {
        projectId: options.projectId,
        maxTokens: 8000, // Context budget
      })

      // 7. Generate grounded answer (Phase 3: Grounded Generation)
      let groundedAnswer: GroundedAnswer | undefined
      try {
        groundedAnswer = await this.groundedGenerator.generate(query, builtContext, normalizedQuery)
      } catch (genError: any) {
        console.error('[KREEngine] Generation failed:', genError)
        // Continue without answer, return context only
      }

      // 8. Create response with built context and grounded answer
      const response: KREResponse = {
        query,
        normalizedQuery,
        chunks: builtContext.contextText
          ? this.chunksFromContext(builtContext)
          : rankedChunks.slice(0, this.config.maxChunks), // Fallback to raw chunks
        confidence: groundedAnswer?.confidence ?? builtContext.confidence,
        sources: builtContext.sources,
        executionTime: Date.now() - startTime,
        // Add Phase 2 metadata
        context: builtContext,
        // Add Phase 3 metadata
        answer: groundedAnswer,
      }

      // 9. Cache result
      this.cache.set(cacheKey, response)

      console.log(
        `[KREEngine] Search completed: ${response.chunks.length} chunks, confidence ${response.confidence.toFixed(2)}, ${response.executionTime}ms`
      )

      return response
    } catch (error: any) {
      console.error('[KREEngine] Search error:', error)
      return this.createEmptyResponse(query, error.message)
    }
  }

  /**
   * Convert built context back to chunks format (for backward compatibility)
   */
  private chunksFromContext(builtContext: BuiltContext): ContextChunk[] {
    // Extract chunks from context text (split by citation markers)
    const chunks: ContextChunk[] = []
    const sections = builtContext.contextText.split(/\n\[cite_\d+:/)

    for (let i = 0; i < builtContext.citations.length; i++) {
      const citation = builtContext.citations[i]
      const section = sections[i + 1] || sections[0] // Handle first section
      const content = section ? section.split('\n[')[0].trim() : citation.snippet

      chunks.push({
        content,
        source: citation.source,
        url: citation.url,
        page: citation.page,
        confidence: citation.confidence,
        modality: citation.imageUrl ? 'image' : 'text',
        metadata: {
          fileName: citation.fileName,
          imageUrl: citation.imageUrl,
          lineNumber: citation.lineNumber,
        },
      })
    }

    return chunks
  }

  /**
   * Create cache key
   */
  private createCacheKey(query: string, options: { userId: string; projectId?: string }): string {
    return `kre:${query.toLowerCase()}:${options.userId}:${options.projectId || 'none'}`
  }

  /**
   * Calculate overall confidence from top chunks
   */
  private calculateOverallConfidence(chunks: typeof import('./types').ContextChunk[]): number {
    if (chunks.length === 0) return 0

    // Average confidence of top chunks, weighted by rank
    let weightedSum = 0
    let weightSum = 0

    chunks.forEach((chunk, index) => {
      const weight = 1 / (index + 1) // Higher weight for top results
      weightedSum += chunk.confidence * weight
      weightSum += weight
    })

    return weightSum > 0 ? weightedSum / weightSum : 0
  }

  /**
   * Count sources
   */
  private countSources(retrievalResults: typeof import('./types').RetrieverResult[]): {
    web: number
    kb: number
    workspace: number
    image: number
  } {
    const counts = { web: 0, kb: 0, workspace: 0, image: 0 }

    for (const result of retrievalResults) {
      counts[result.source] += result.chunks.length
    }

    return counts
  }

  /**
   * Create empty response (error case)
   */
  private createEmptyResponse(query: string, error?: string): KREResponse {
    const emptyQuery: NormalizedQuery = {
      originalQuery: query,
      intent: 'factual',
      topic: query,
      depth: 'basic',
      domains: [],
      keywords: [],
      synonyms: [],
      subQueries: [],
      queryType: 'factual',
    }

    return {
      query,
      normalizedQuery: emptyQuery,
      chunks: [],
      confidence: 0,
      sources: { web: 0, kb: 0, workspace: 0, image: 0 },
      executionTime: 0,
    }
  }
}
