/**
 * Retrieval Orchestrator
 * Executes all retrievers in parallel with timeout protection and failure isolation
 */

import { RetrieverResult, ContextChunk } from './types'
import { getKREConfig } from './config'
import { WebRetriever } from './retrievers/WebRetriever'
import { KnowledgeBaseRetriever } from './retrievers/KnowledgeBaseRetriever'
import { WorkspaceRetriever } from './retrievers/WorkspaceRetriever'
import { ImageRetriever } from './retrievers/ImageRetriever'
import { BM25Retriever } from './retrievers/BM25Retriever'
import { NormalizedQuery } from './types'
import { HybridSearchFusion } from './search/HybridSearchFusion'

export class RetrievalOrchestrator {
  private webRetriever: WebRetriever
  private kbRetriever: KnowledgeBaseRetriever
  private workspaceRetriever: WorkspaceRetriever
  private imageRetriever: ImageRetriever
  private bm25Retriever: BM25Retriever
  private hybridFusion: HybridSearchFusion
  private config = getKREConfig()

  constructor() {
    this.webRetriever = new WebRetriever()
    this.kbRetriever = new KnowledgeBaseRetriever()
    this.workspaceRetriever = new WorkspaceRetriever()
    this.imageRetriever = new ImageRetriever()
    this.bm25Retriever = new BM25Retriever()
    const rrfK = parseInt(process.env.KRE_RRF_K || '60')
    this.hybridFusion = new HybridSearchFusion(rrfK)
  }

  /**
   * Execute all retrievers in parallel with timeout protection
   */
  async retrieve(
    query: string,
    normalizedQuery: NormalizedQuery,
    options: {
      userId: string
      groupIds?: string[]
      projectId?: string
    }
  ): Promise<RetrieverResult[]> {
    const startTime = Date.now()
    const results: RetrieverResult[] = []

    // Optimized timeout wrapper with reduced timeout for faster responses
    const optimizedTimeout = Math.min(this.config.timeout, 8000) // Max 8 seconds per retriever
    const withTimeout = <T>(promise: Promise<T>, timeoutMs: number, retrieverName: string): Promise<T> => {
      return Promise.race([
        promise,
        new Promise<T>((_, reject) =>
          setTimeout(() => reject(new Error(`${retrieverName} timeout after ${timeoutMs}ms`)), timeoutMs)
        ),
      ])
    }

    // Execute all retrievers in parallel
    const promises: Promise<RetrieverResult>[] = []

    // Web Retriever
    if (this.config.webSearchEnabled) {
      promises.push(
        withTimeout(
          this.webRetriever
            .retrieve(query, normalizedQuery.subQueries)
            .then(chunks => ({
              chunks,
              source: 'web' as const,
              executionTime: Date.now() - startTime,
            })),
          optimizedTimeout,
          'WebRetriever'
        ).catch(error => ({
          chunks: [],
          source: 'web' as const,
          executionTime: Date.now() - startTime,
          error: error.message,
        }))
      )
    }

    // Knowledge Base Retriever
    if (this.config.kbSearchEnabled) {
      promises.push(
        withTimeout(
          this.kbRetriever
            .retrieve(query, options.userId, options.groupIds, normalizedQuery.subQueries)
            .then(chunks => ({
              chunks,
              source: 'kb' as const,
              executionTime: Date.now() - startTime,
            })),
          optimizedTimeout,
          'KnowledgeBaseRetriever'
        ).catch(error => ({
          chunks: [],
          source: 'kb' as const,
          executionTime: Date.now() - startTime,
          error: error.message,
        }))
      )
    }

    // BM25 Retriever (Elasticsearch keyword search)
    // Always attempt BM25 search, it will return empty results if unavailable (graceful degradation)
    promises.push(
      withTimeout(
        this.bm25Retriever
          .retrieve(query, {
            limit: 20,
            userId: options.userId,
            groupIds: options.groupIds,
          })
          .then(chunks => {
            // Mark BM25 chunks for hybrid fusion
            chunks.forEach(chunk => {
              if (!chunk.metadata) chunk.metadata = {}
              chunk.metadata.source = 'bm25'
            })
            return {
              chunks,
              source: 'kb' as const, // BM25 results are treated as KB source
              executionTime: Date.now() - startTime,
            }
          }),
        optimizedTimeout,
        'BM25Retriever'
      ).catch(error => ({
        chunks: [],
        source: 'kb' as const,
        executionTime: Date.now() - startTime,
        error: error.message,
      }))
    )

    // Workspace Retriever
    if (this.config.workspaceSearchEnabled && options.projectId) {
      promises.push(
        withTimeout(
          this.workspaceRetriever
            .retrieve(query, options.projectId, normalizedQuery.subQueries)
            .then(chunks => {
              // Add projectId to metadata
              chunks.forEach(chunk => {
                chunk.metadata.projectId = options.projectId
              })
              return {
                chunks,
                source: 'workspace' as const,
                executionTime: Date.now() - startTime,
              }
            }),
          this.config.timeout,
          'WorkspaceRetriever'
        ).catch(error => ({
          chunks: [],
          source: 'workspace' as const,
          executionTime: Date.now() - startTime,
          error: error.message,
        }))
      )
    }

    // Image Retriever
    if (this.config.imageSearchEnabled) {
      promises.push(
        withTimeout(
          this.imageRetriever
            .retrieve(query, options.userId, options.groupIds)
            .then(chunks => ({
              chunks,
              source: 'image' as const,
              executionTime: Date.now() - startTime,
            })),
          this.config.timeout,
          'ImageRetriever'
        ).catch(error => ({
          chunks: [],
          source: 'image' as const,
          executionTime: Date.now() - startTime,
          error: error.message,
        }))
      )
    }

    // Wait for all retrievers (all will resolve, even on failure)
    const settledResults = await Promise.allSettled(promises)

    // Collect results and separate BM25 vs vector chunks for hybrid fusion
    const bm25Chunks: ContextChunk[] = []
    const vectorChunks: ContextChunk[] = []
    const otherChunks: ContextChunk[] = [] // Web, workspace, image

    for (const settled of settledResults) {
      if (settled.status === 'fulfilled') {
        const result = settled.value
        results.push(result)
        if (result.error) {
          console.warn(`[RetrievalOrchestrator] ${result.source} failed:`, result.error)
        } else {
          // Separate chunks for hybrid fusion
          result.chunks.forEach(chunk => {
            if (chunk.metadata?.source === 'bm25') {
              bm25Chunks.push(chunk)
            } else if (result.source === 'kb' && !chunk.metadata?.source) {
              // KB retriever results are vector-based
              vectorChunks.push(chunk)
            } else {
              // Web, workspace, image chunks - keep separate
              otherChunks.push(chunk)
            }
          })
        }
      } else {
        console.error('[RetrievalOrchestrator] Retriever promise rejected:', settled.reason)
      }
    }

    // Apply hybrid fusion if we have both BM25 and vector results
    let fusedChunks: ContextChunk[] = []
    if (bm25Chunks.length > 0 && vectorChunks.length > 0) {
      console.log(`[RetrievalOrchestrator] Applying hybrid fusion: ${bm25Chunks.length} BM25 + ${vectorChunks.length} vector chunks`)
      fusedChunks = this.hybridFusion.fuse(bm25Chunks, vectorChunks, this.config.maxChunks)
      
      // Replace KB results with fused results
      const kbResult = results.find(r => r.source === 'kb' && !r.chunks.some(c => c.metadata?.source === 'bm25'))
      if (kbResult) {
        kbResult.chunks = fusedChunks
      } else {
        // Add fused results as new KB result
        results.push({
          chunks: fusedChunks,
          source: 'kb' as const,
          executionTime: Date.now() - startTime,
        })
      }
    } else if (bm25Chunks.length > 0) {
      // Only BM25 results - use them directly
      fusedChunks = bm25Chunks.slice(0, this.config.maxChunks)
      const kbResult = results.find(r => r.source === 'kb' && r.chunks.some(c => c.metadata?.source === 'bm25'))
      if (kbResult) {
        kbResult.chunks = fusedChunks
      }
    } else if (vectorChunks.length > 0) {
      // Only vector results - use them directly
      fusedChunks = vectorChunks.slice(0, this.config.maxChunks)
    }

    const totalTime = Date.now() - startTime
    const totalChunks = results.reduce((sum, r) => sum + r.chunks.length, 0)
    console.log(
      `[RetrievalOrchestrator] Completed ${results.length} retrievers in ${totalTime}ms (${totalChunks} total chunks, ${fusedChunks.length} fused)`
    )

    return results
  }
}
