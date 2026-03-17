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
import { ConversationManager } from './conversation/ConversationManager'
import { ConversationContextBuilder } from './conversation/ConversationContext'
import { SemanticQueryCache } from './cache/SemanticQueryCache'
import { FocusModeManager } from './focus/FocusMode'
import { RelatedQuestionsGenerator } from './focus/RelatedQuestionsGenerator'
import { captureKreException } from './logging/KreSentry'
import { nanoid } from 'nanoid'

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
  private conversationManager: ConversationManager
  private conversationContextBuilder: ConversationContextBuilder
  private semanticCache: SemanticQueryCache
  private focusModeManager: FocusModeManager
  private relatedQuestionsGenerator: RelatedQuestionsGenerator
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
    this.conversationManager = new ConversationManager()
    this.conversationContextBuilder = new ConversationContextBuilder()
    this.semanticCache = new SemanticQueryCache()
    this.focusModeManager = new FocusModeManager()
    this.relatedQuestionsGenerator = new RelatedQuestionsGenerator()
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
      conversationId?: string
      focusMode?: string
      thinkingEnabled?: boolean
    }
  ): Promise<KREResponse> {
    const startTime = Date.now()
    
    // Start Sentry transaction for performance monitoring (optional)
    let transaction: any = null
    try {
      // Use @sentry/node which is already in dependencies
      // Use require to avoid build-time resolution issues with optional dependencies
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const Sentry = require('@sentry/node') as any
      if (Sentry && Sentry.startTransaction) {
        transaction = Sentry.startTransaction({
          op: 'kre.search',
          name: 'KRE Search',
          tags: {
            component: 'kre',
            domain: 'general',
            focusMode: options.focusMode || 'general',
          },
          data: {
            queryLength: query.length,
            hasConversationId: !!options.conversationId,
            hasProjectId: !!options.projectId,
          },
        })
      }
    } catch (error) {
      // Sentry not available, continue without it
    }

    // Load conversation context if conversationId is provided
    let conversationContext = null
    let enhancedQuery = query
    if (options.conversationId) {
      try {
        conversationContext = await this.conversationManager.getConversationContext(
          options.conversationId,
          options.userId
        )
        if (conversationContext) {
          // Enhance query with conversation context
          enhancedQuery = this.conversationContextBuilder.enhanceQueryWithContext(
            query,
            conversationContext
          )
          console.log('[KREEngine] Conversation context loaded:', {
            conversationId: options.conversationId,
            messageCount: conversationContext.messageCount,
            isFollowUp: enhancedQuery !== query,
          })
        }
      } catch (error) {
        console.warn('[KREEngine] Failed to load conversation context:', error)
        // Continue without conversation context
      }
    }

    // Check Redis cache first (long-term) - use original query for cache key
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

    // Check semantic cache (similar queries)
    const semanticCached = await this.semanticCache.findSimilar(
      query,
      options.userId,
      options.projectId
    )
    if (semanticCached) {
      console.log('[KREEngine] Returning semantically similar cached result')
      return semanticCached
    }

    // Check memory (long-term) - use enhanced query for memory lookup
    let normalizedQuery: NormalizedQuery
    try {
      normalizedQuery = await this.queryNormalizer.normalize(enhancedQuery)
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

    // Check if multi-hop reasoning is enabled (per-request thinking flag overrides env default)
    const multiHopEnabled = options.thinkingEnabled === true || process.env.KRE_MULTI_HOP_ENABLED !== 'false'
    if (multiHopEnabled) {
      const { QueryDecomposer } = await import('./reasoning/QueryDecomposer')
      const { SubQueryGenerator } = await import('./reasoning/SubQueryGenerator')
      const { ContextFuser } = await import('./reasoning/ContextFuser')
      const { HopTracker } = await import('./reasoning/HopTracker')
      
      const decomposer = new QueryDecomposer()
      const subQueryGenerator = new SubQueryGenerator()
      const contextFuser = new ContextFuser()
      const hopTracker = new HopTracker()
      
      // When Thinking is on, prefer multi-hop path; otherwise only when query is clearly multi-hop
      const useMultiHopPath = options.thinkingEnabled === true || decomposer.isMultiHop(query, normalizedQuery)
      if (useMultiHopPath) {
        console.log('[KREEngine] Multi-hop query detected, decomposing...')
        
        // Decompose query
        const subQueries = await decomposer.decompose(query, normalizedQuery)
        
        if (subQueries.length > 1) {
          // Execute sub-queries
          const hopResults = await subQueryGenerator.executeSubQueries(subQueries, options)
          
          // Fuse contexts
          const fused = contextFuser.fuse(hopResults, subQueries)
          
          // Generate final answer from fused context
          const finalAnswer = await this.groundedGenerator.generate(
            query,
            fused.context,
            normalizedQuery,
            undefined,
            { thinkingEnabled: options.thinkingEnabled }
          )
          
          // Track reasoning chain
          const queryId = `query-${Date.now()}-${Math.random().toString(36).substring(7)}`
          hopTracker.track(
            queryId,
            query,
            fused.hopChain,
            finalAnswer.answer
          )
          
          // Build response
          const executionTime = Date.now() - startTime
          const response: KREResponse = {
            query,
            normalizedQuery,
            chunks: Array.from(hopResults.values()).flatMap(r => r.chunks),
            context: fused.context,
            answer: finalAnswer,
            confidence: finalAnswer.confidence,
            executionTime,
            sources: fused.context.sources,
            answerId: this.generateAnswerId(),
            metadata: {
              multiHop: true,
              hops: fused.hopChain.length,
              reasoningChain: queryId,
            },
          }
          
          // Cache response
          this.cache.set(cacheKey, response)
          await this.redisCache.set('query-answer', cacheKey, response, this.config.cacheTTL)
          
          return response
        }
      }
    }

    try {
      // normalizedQuery already created above for memory lookup
      // 2. Retrieve from all sources (parallel)
      console.log('[KREEngine] Starting retrieval for query:', query)
      const retrievalStartTime = Date.now()
      let retrievalResults = await this.orchestrator.retrieve(query, normalizedQuery, options)
      const retrievalTime = Date.now() - retrievalStartTime
      console.log('[KREEngine] Retrieval completed in', retrievalTime, 'ms:', {
        webResults: retrievalResults.find(r => r.source === 'web')?.chunks.length || 0,
        kbResults: retrievalResults.find(r => r.source === 'kb')?.chunks.length || 0,
        workspaceResults: retrievalResults.find(r => r.source === 'workspace')?.chunks.length || 0,
        imageResults: retrievalResults.find(r => r.source === 'image')?.chunks.length || 0,
      })

      // 3. Normalize results
      let allChunks = this.resultNormalizer.normalize(retrievalResults)
      console.log('[KREEngine] Normalized to', allChunks.length, 'chunks')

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
      console.log('[KREEngine] Building context from', rankedChunks.length, 'ranked chunks')
      const contextStartTime = Date.now()
      const builtContext = await this.contextBuilder.build(rankedChunks, normalizedQuery, {
        projectId: options.projectId,
        maxTokens: 8000, // Context budget
      })
      const contextTime = Date.now() - contextStartTime
      console.log('[KREEngine] Context built in', contextTime, 'ms:', {
        contextTextLength: builtContext.contextText?.length || 0,
        citationsCount: builtContext.citations.length,
        confidence: builtContext.confidence.toFixed(2),
        qualityScore: builtContext.qualityScore.toFixed(2),
        sources: builtContext.sources,
      })

      // 7. Generate grounded answer (Phase 3: Grounded Generation)
      console.log('[KREEngine] Generating grounded answer')
      const generationStartTime = Date.now()
      
      // NEW: Try direct generation first when web sources exist
      let groundedAnswer: GroundedAnswer | undefined
      const hasWebSources = builtContext.sources && builtContext.sources.web > 0
      
      if (hasWebSources && rankedChunks.length > 0) {
        try {
          console.log('[KREEngine] Attempting direct LLM generation with context chunks')
          const directAnswer = await this.groundedGenerator.generateDirectAnswer(
            query,
            rankedChunks.slice(0, 10), // Top 10 chunks
            builtContext.citations
          )
          
          if (directAnswer && directAnswer.answer && directAnswer.answer.trim().length > 50) {
            console.log('[KREEngine] Direct generation succeeded:', {
              answerLength: directAnswer.answer.length,
              citationsCount: directAnswer.citations?.length || 0,
              confidence: directAnswer.confidence,
            })
            groundedAnswer = directAnswer
          } else {
            console.warn('[KREEngine] Direct generation produced short answer, falling back to standard pipeline')
          }
        } catch (directError: any) {
          console.warn('[KREEngine] Direct generation failed, using standard pipeline:', directError.message)
          // Fall through to standard generation
        }
      }
      
      // Use cost-based routing to select model
      const routingDecision = this.costRouter.route(normalizedQuery, {
        userId: options.userId,
        userTier: 'free', // TODO: Get from user
        estimatedTokens: builtContext.tokenCount,
      })

      // Build conversation history for prompt if conversation exists
      let conversationHistoryText: string | undefined
      if (conversationContext) {
        const promptContext = this.conversationContextBuilder.buildConversationHistory(conversationContext)
        conversationHistoryText = promptContext.conversationHistory
      }

      // If direct generation didn't produce a good answer, use standard pipeline
      if (!groundedAnswer || !groundedAnswer.answer || groundedAnswer.answer.trim().length < 50) {
        try {
          // Generate with cost-optimized model selection and conversation history
          groundedAnswer = await this.groundedGenerator.generate(
            query,
            builtContext,
            normalizedQuery,
            conversationHistoryText,
            { thinkingEnabled: options.thinkingEnabled }
          )
          const generationTime = Date.now() - generationStartTime
          console.log('[KREEngine] Standard generation completed in', generationTime, 'ms:', {
            answerLength: groundedAnswer.answer?.length || 0,
            citationsCount: groundedAnswer.citations?.length || 0,
            confidence: groundedAnswer.confidence?.toFixed(2) || '0',
            followupsCount: groundedAnswer.followups?.length || 0,
            answerPreview: groundedAnswer.answer?.substring(0, 100) || 'NO ANSWER',
            hasWebSources: builtContext.sources?.web > 0,
            fallbackUsed: groundedAnswer.metadata?.fallbackUsed || false,
          })
          
          // Track cost
          if (groundedAnswer && routingDecision.estimatedCost > 0) {
            this.costRouter.trackCost(options.userId, routingDecision.estimatedCost)
          }
        } catch (genError: any) {
          const generationTime = Date.now() - generationStartTime
          console.error('[KREEngine] Standard generation failed after', generationTime, 'ms:', genError.message || genError)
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
      } else {
        // Direct generation succeeded, log it
        const generationTime = Date.now() - generationStartTime
        console.log('[KREEngine] Direct generation completed in', generationTime, 'ms:', {
          answerLength: groundedAnswer.answer?.length || 0,
          citationsCount: groundedAnswer.citations?.length || 0,
          confidence: groundedAnswer.confidence?.toFixed(2) || '0',
          directGeneration: true,
        })
      }

      // CRITICAL FIX: Validate answer has actual content
      // Check if answer is missing, empty, or only contains warning
      // Note: hasWebSources is already defined above at line 165
      const answerIsEmpty = !groundedAnswer || 
                            !groundedAnswer.answer || 
                            groundedAnswer.answer.trim().length === 0
      
      const isOnlyWarning = groundedAnswer?.answer?.includes('⚠️ **Limited Sources**') ||
                            groundedAnswer?.answer?.includes('Limited Sources - This answer uses AI knowledge')
      
      // ALWAYS ensure we have a real answer when web sources exist
      if (answerIsEmpty || (isOnlyWarning && hasWebSources)) {
        console.warn('[KREEngine] Answer is empty or only warning, regenerating. Answer state:', {
          hasAnswer: !!groundedAnswer,
          answerLength: groundedAnswer?.answer?.length || 0,
          isOnlyWarning,
          hasWebSources,
          webSourcesCount: builtContext.sources?.web || 0
        })
        
        // If web sources exist, ALWAYS force real answer generation
        if (hasWebSources) {
          console.log('[KREEngine] Web sources exist, forcing real answer generation')
          try {
            // Force LLM fallback but with better prompt to generate real answer
            const generator = this.groundedGenerator as any
            groundedAnswer = await generator.generateWithLLMFallback(query, normalizedQuery)
            
            // Validate the generated answer has content
            if (!groundedAnswer || !groundedAnswer.answer || groundedAnswer.answer.trim().length < 50) {
              console.warn('[KREEngine] Generated answer is too short, creating enhanced answer')
              const summaryParts = builtContext.citations
                .slice(0, 3)
                .map((c) => (c.snippet || '').trim().slice(0, 140))
                .filter(Boolean)
              const summaryText = summaryParts.length
                ? `Summary from retrieved sources: ${summaryParts.join(' … ')}. See citations above for full details.`
                : `The ${builtContext.citations.length} retrieved source${builtContext.citations.length !== 1 ? 's' : ''} contain information about "${query}". See the cited sources above for details.`
              groundedAnswer = {
                answer: summaryText,
                citations: builtContext.citations.slice(0, Math.min(5, builtContext.citations.length)).map((c, i) => ({
                  chunk_id: i + 1,
                  source: c.source,
                  url: c.url,
                  page: c.page,
                  fileName: c.fileName,
                })),
                confidence: 0.65,
                followups: [],
                metadata: { fallbackUsed: true, fallbackReason: 'Generation produced short answer, enhanced with context' }
              }
            }
            
            console.log('[KREEngine] Successfully generated real answer. Length:', groundedAnswer.answer.length)
          } catch (fallbackError: any) {
            console.error('[KREEngine] LLM fallback failed:', fallbackError)
            const summaryParts = builtContext.citations
              .slice(0, 3)
              .map((c) => (c.snippet || '').trim().slice(0, 140))
              .filter(Boolean)
            const summaryText = summaryParts.length
              ? `Summary from sources: ${summaryParts.join(' … ')}. See citations for details.`
              : `Retrieved ${builtContext.citations.length} source${builtContext.citations.length !== 1 ? 's' : ''} about "${query}". See the cited sources above for details.`
            groundedAnswer = {
              answer: summaryText,
              citations: builtContext.citations.slice(0, Math.min(5, builtContext.citations.length)).map((c, i) => ({
                chunk_id: i + 1,
                source: c.source,
                url: c.url,
                page: c.page,
                fileName: c.fileName,
              })),
              confidence: 0.6,
              followups: [],
              metadata: { fallbackUsed: true, fallbackReason: 'Generation failed, using context-based answer' }
            }
          }
        } else {
          // No web sources - use standard fallback
          console.warn('[KREEngine] No answer generated and no web sources, using fallback')
          groundedAnswer = {
            answer: '⚠️ **Limited Sources** - This answer uses AI knowledge. For verified sources, configure web search APIs (TAVILY_API_KEY or BRAVE_API_KEY).',
            citations: [],
            confidence: 0.65,
            followups: [],
            metadata: { fallbackUsed: true, fallbackReason: 'Generation failed' }
          }
        }
      }
      
      // Final validation: ensure answer ALWAYS has minimum content (even if it's a fallback)
      if (!groundedAnswer || !groundedAnswer.answer || groundedAnswer.answer.trim().length < 20) {
        console.error('[KREEngine] Answer is still too short after all fixes, creating minimal answer')
        const citations = builtContext.citations || []
        const summaryParts = citations.slice(0, 3).map((c) => (c.snippet || '').trim().slice(0, 120)).filter(Boolean)
        const summaryText = summaryParts.length
          ? `Summary from sources: ${summaryParts.join(' … ')}. See citations for details.`
          : `Found ${citations.length} source${citations.length !== 1 ? 's' : ''} about "${query}". See the cited sources above for details.`
        groundedAnswer = {
          answer: summaryText,
          citations: citations.slice(0, 5).map((c, i) => ({
            chunk_id: i + 1,
            source: c.source,
            url: c.url,
            page: c.page,
            fileName: c.fileName,
          })),
          confidence: 0.5,
          followups: [],
          metadata: { fallbackUsed: true, fallbackReason: 'All generation attempts failed, using minimal answer' }
        }
      }
      
      // Log final answer state
      console.log('[KREEngine] Final answer state:', {
        hasAnswer: !!groundedAnswer,
        answerLength: groundedAnswer?.answer?.length || 0,
        answerPreview: groundedAnswer?.answer?.substring(0, 100) || 'NO ANSWER',
        citationsCount: groundedAnswer?.citations?.length || 0,
        confidence: groundedAnswer?.confidence || 0
      })

      // 8. Calculate confidence (accounting for fallback mode)
      const usedFallback = groundedAnswer?.metadata?.fallbackUsed === true
      const finalConfidence = this.calculateConfidenceWithFallback(
        rankedChunks,
        builtContext.confidence,
        groundedAnswer?.confidence,
        usedFallback
      )

      // 8.5. Generate related questions if not already present
      if (!groundedAnswer.followups || groundedAnswer.followups.length === 0) {
        try {
          const relatedQuestions = await this.relatedQuestionsGenerator.generate(
            query,
            groundedAnswer,
            builtContext,
            3
          )
          if (relatedQuestions.length > 0) {
            groundedAnswer.followups = relatedQuestions
          }
        } catch (error: any) {
          console.warn('[KREEngine] Failed to generate related questions:', error)
          // Continue without related questions
        }
      }

      // 8.6. Enrich trust metrics for UI (hallucinationScore, consensusScore, confidenceLevel)
      try {
        this.groundedGenerator.enrichTrustMetadata(groundedAnswer, builtContext)
      } catch (trustErr: any) {
        console.warn('[KREEngine] Trust metadata enrichment failed:', trustErr?.message)
      }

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
        context: builtContext,
        answer: groundedAnswer,
        answerId: this.generateAnswerId(),
      }

      // 9. Cache result (short-term in-memory)
      this.cache.set(cacheKey, response)

      // 9.5. Cache in Redis (long-term, async - don't block)
      this.redisCache.set('query-answer', cacheKey, response).catch((error) => {
        console.error('[KREEngine] Failed to cache in Redis:', error)
      })

      // 9.6. Cache in semantic cache (async - don't block)
      this.semanticCache.cache(query, response, options.userId, options.projectId).catch((error) => {
        console.error('[KREEngine] Failed to cache in semantic cache:', error)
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

      // 10.5. Store in conversation if conversationId is provided (async - don't block)
      if (options.conversationId) {
        // Add user message
        this.conversationManager
          .addMessage(options.conversationId, options.userId, {
            role: 'user',
            query,
          })
          .catch((error) => {
            console.error('[KREEngine] Failed to add user message to conversation:', error)
          })

        // Add assistant response
        this.conversationManager
          .addMessage(options.conversationId, options.userId, {
            role: 'assistant',
            answer: groundedAnswer?.answer,
            response,
          })
          .catch((error) => {
            console.error('[KREEngine] Failed to add assistant message to conversation:', error)
          })
      }

      // Log memory write
      await this.memorySafety.logAccess(
        options.userId,
        'write',
        'query',
        { projectId: options.projectId, query }
      )

      console.log('[KREEngine]', JSON.stringify({
        stage: 'search_complete',
        query: query.substring(0, 50),
        chunksCount: response.chunks.length,
        confidence: response.confidence.toFixed(2),
        executionTime: response.executionTime,
        sources: response.sources,
        hasAnswer: !!response.answer,
        answerLength: response.answer?.answer?.length || 0,
        citationsCount: response.answer?.citations?.length || 0,
        timestamp: Date.now()
      }))

      return response
    } catch (error: any) {
      console.error('[KREEngine] Search error:', error)
      
      // Capture exception in Sentry
      captureKreException(error, {
        query: query.substring(0, 100), // Truncate for privacy
        userId: options.userId,
        conversationId: options.conversationId,
        focusMode: options.focusMode,
        projectId: options.projectId,
      })
      
      // Complete transaction if started
      if (transaction) {
        try {
          transaction.setStatus('internal_error')
          transaction.finish()
        } catch (e) {
          // Ignore transaction errors
        }
      }
      
      return this.createEmptyResponse(query, error.message)
    } finally {
      // Complete transaction if still open
      if (transaction) {
        try {
          if (!transaction.status) {
            transaction.setStatus('ok')
          }
          transaction.finish()
        } catch (e) {
          // Ignore transaction errors
        }
      }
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

  /** Generate a unique id for this answer (used for feedback). */
  private generateAnswerId(): string {
    return nanoid(16)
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
