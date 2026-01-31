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
import { GroundedGenerator } from './generation/GroundedGenerator'
import { MemoryManager } from './memory/MemoryManager'
import { MemorySafety } from './memory/MemorySafety'
import { getRedisCache } from '../cache/RedisCache'
import { getQueueManager } from '../queue/QueueManager'
import { CostRouter } from './routing/CostRouter'
import { ModelFallback } from './fallback/ModelFallback'

export class KREEngine {
  private queryNormalizer: QueryNormalizer
  private orchestrator: RetrievalOrchestrator
  private resultNormalizer: ResultNormalizer
  private rankingEngine: RankingEngine
  private contextBuilder: ContextBuilder
  private groundedGenerator: GroundedGenerator
  private cache: ResultCache
  private redisCache = getRedisCache()
  private queueManager = getQueueManager()
  private memoryManager: MemoryManager
  private memorySafety: MemorySafety
  private costRouter: CostRouter
  private modelFallback: ModelFallback
  private config = getKREConfig()

  constructor() {
    this.queryNormalizer = new QueryNormalizer()
    this.orchestrator = new RetrievalOrchestrator()
    this.resultNormalizer = new ResultNormalizer()
    this.rankingEngine = new RankingEngine()
    this.contextBuilder = new ContextBuilder()
    this.groundedGenerator = new GroundedGenerator()
    this.cache = new ResultCache()
    this.memoryManager = new MemoryManager()
    this.memorySafety = new MemorySafety()
    this.costRouter = new CostRouter()
    this.modelFallback = new ModelFallback()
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

    // Check Redis cache first (long-term)
    const cacheKey = this.createCacheKey(query, options)
    const redisCached = await this.redisCache.get<KREResponse>('query-answer', cacheKey)
    if (redisCached) {
      console.log('[KREEngine] Returning Redis cached result')
      return redisCached
    }

    // Check in-memory cache (short-term)
    const cached = this.cache.get(cacheKey)
    if (cached) {
      console.log('[KREEngine] Returning cached result')
      return cached
    }

    // Check memory (long-term)
    let normalizedQuery: NormalizedQuery
    try {
      normalizedQuery = await this.queryNormalizer.normalize(query)
    } catch (error) {
      console.error('[KREEngine] Query normalization failed:', error)
      return this.createEmptyResponse(query, 'Query normalization failed')
    }

    const memoryResult = await this.memoryManager.lookup(
      query,
      normalizedQuery,
      options.userId,
      options.projectId
    )

    // If high-confidence query memory match, reuse
    if (memoryResult.queryMemory?.canReuse) {
      console.log('[KREEngine] Returning memory result (confidence:', memoryResult.queryMemory.confidence, ')')
      await this.memorySafety.logAccess(
        options.userId,
        'read',
        'query',
        { projectId: options.projectId, query }
      )
      return memoryResult.queryMemory.response
    }

    // Check if KRE is enabled
    if (!this.config.enabled) {
      return this.createEmptyResponse(query, 'KRE is disabled')
    }

    try {
      // normalizedQuery already created above for memory lookup
      // 2. Retrieve from all sources (parallel)
      let retrievalResults = await this.orchestrator.retrieve(query, normalizedQuery, options)

      // 3. Normalize results
      let allChunks = this.resultNormalizer.normalize(retrievalResults)

      // 3.5. Enrich with memory context
      if (memoryResult.contextMemory || memoryResult.userMemory || memoryResult.projectMemory) {
        allChunks = this.memoryManager.enrichRetrieval(allChunks, memoryResult)
        console.log('[KREEngine] Enriched retrieval with memory context')
      }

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
      // Use cost-based routing to select model
      const routingDecision = this.costRouter.route(normalizedQuery, {
        userId: options.userId,
        userTier: 'free', // TODO: Get from user
        estimatedTokens: builtContext.tokenCount,
      })

      let groundedAnswer: GroundedAnswer | undefined
      try {
        // Generate with cost-optimized model selection
        groundedAnswer = await this.groundedGenerator.generate(query, builtContext, normalizedQuery)
        
        // Track cost
        if (groundedAnswer && routingDecision.estimatedCost > 0) {
          this.costRouter.trackCost(options.userId, routingDecision.estimatedCost)
        }
      } catch (genError: any) {
        console.error('[KREEngine] Generation failed:', genError)
        // If generation fails, try LLM fallback directly
        if (!groundedAnswer) {
          console.log('[KREEngine] Attempting direct LLM fallback after generation failure')
          try {
            // Access private method via type assertion (needed for error recovery)
            const generator = this.groundedGenerator as any
            groundedAnswer = await generator.generateWithLLMFallback(query, normalizedQuery)
          } catch (fallbackError: any) {
            console.error('[KREEngine] LLM fallback also failed:', fallbackError)
            // Use guard's fallback answer as last resort
            const guard = (this.groundedGenerator as any).guard
            groundedAnswer = guard.getFallbackAnswer()
          }
        }
      }

      // If no answer generated, use fallback
      if (!groundedAnswer) {
        console.warn('[KREEngine] No answer generated, using fallback')
        groundedAnswer = {
          answer: '⚠️ **Limited Sources** - This answer uses AI knowledge. For verified sources, configure web search APIs (TAVILY_API_KEY or BRAVE_API_KEY).',
          citations: [],
          confidence: 0.65,
          followups: [],
          metadata: { fallbackUsed: true, fallbackReason: 'Generation failed' }
        }
      }

      // 8. Calculate confidence (accounting for fallback mode)
      const usedFallback = groundedAnswer?.metadata?.fallbackUsed === true
      const finalConfidence = this.calculateConfidenceWithFallback(
        rankedChunks,
        builtContext.confidence,
        groundedAnswer?.confidence,
        usedFallback
      )

      // 9. Create response with built context and grounded answer
      const response: KREResponse = {
        query,
        normalizedQuery,
        chunks: builtContext.contextText
          ? this.chunksFromContext(builtContext)
          : rankedChunks.slice(0, this.config.maxChunks), // Fallback to raw chunks
        confidence: finalConfidence,
        sources: builtContext.sources,
        executionTime: Date.now() - startTime,
        // Add Phase 2 metadata
        context: builtContext,
        // Add Phase 3 metadata
        answer: groundedAnswer,
      }

      // 9. Cache result (short-term in-memory)
      this.cache.set(cacheKey, response)

      // 9.5. Cache in Redis (long-term, async - don't block)
      this.redisCache.set('query-answer', cacheKey, response).catch((error) => {
        console.error('[KREEngine] Failed to cache in Redis:', error)
      })

      // 10. Store in memory (long-term, async - don't block)
      this.memoryManager
        .store({
          userId: options.userId,
          projectId: options.projectId,
          query,
          normalizedQuery,
          response,
          contextChunks: rankedChunks,
        })
        .catch((error) => {
          console.error('[KREEngine] Failed to store in memory:', error)
        })

      // Log memory write
      await this.memorySafety.logAccess(
        options.userId,
        'write',
        'query',
        { projectId: options.projectId, query }
      )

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
   * Calculate confidence accounting for fallback mode and source quality
   */
  private calculateConfidenceWithFallback(
    chunks: typeof import('./types').ContextChunk[],
    contextConfidence: number,
    answerConfidence: number | undefined,
    usedFallback: boolean
  ): number {
    // If fallback was used, return fallback confidence
    if (usedFallback) {
      return answerConfidence ?? 0.65 // Medium confidence for LLM fallback
    }

    // If we have an answer confidence, use it (it's from grounded generation)
    if (answerConfidence !== undefined) {
      return answerConfidence
    }

    // If we have chunks, calculate weighted confidence with source quality bonus
    if (chunks.length > 0) {
      let weightedSum = 0
      let weightSum = 0

      chunks.forEach((chunk, index) => {
        const baseWeight = 1 / (index + 1) // Higher weight for top results
        // Source quality bonus: web > kb > workspace
        const sourceBonus = 
          chunk.source === 'web' ? 0.1 : 
          chunk.source === 'kb' ? 0.05 : 
          0
        const weight = baseWeight + sourceBonus
        weightedSum += chunk.confidence * weight
        weightSum += weight
      })

      const calculatedConfidence = weightSum > 0 ? weightedSum / weightSum : 0
      // Cap at 95% (never 100% to indicate some uncertainty)
      return Math.min(0.95, calculatedConfidence)
    }

    // Fallback to context confidence if available
    if (contextConfidence > 0) {
      return contextConfidence
    }

    // No sources, no context, no answer
    return 0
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
