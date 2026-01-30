/**
 * Retrieval Orchestrator
 * Executes all retrievers in parallel with timeout protection and failure isolation
 */

import { RetrieverResult } from './types'
import { getKREConfig } from './config'
import { WebRetriever } from './retrievers/WebRetriever'
import { KnowledgeBaseRetriever } from './retrievers/KnowledgeBaseRetriever'
import { WorkspaceRetriever } from './retrievers/WorkspaceRetriever'
import { ImageRetriever } from './retrievers/ImageRetriever'
import { NormalizedQuery } from './types'

export class RetrievalOrchestrator {
  private webRetriever: WebRetriever
  private kbRetriever: KnowledgeBaseRetriever
  private workspaceRetriever: WorkspaceRetriever
  private imageRetriever: ImageRetriever
  private config = getKREConfig()

  constructor() {
    this.webRetriever = new WebRetriever()
    this.kbRetriever = new KnowledgeBaseRetriever()
    this.workspaceRetriever = new WorkspaceRetriever()
    this.imageRetriever = new ImageRetriever()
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

    // Create timeout wrapper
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
          this.config.timeout,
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
          this.config.timeout,
          'KnowledgeBaseRetriever'
        ).catch(error => ({
          chunks: [],
          source: 'kb' as const,
          executionTime: Date.now() - startTime,
          error: error.message,
        }))
      )
    }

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

    // Collect results
    for (const settled of settledResults) {
      if (settled.status === 'fulfilled') {
        results.push(settled.value)
        if (settled.value.error) {
          console.warn(`[RetrievalOrchestrator] ${settled.value.source} failed:`, settled.value.error)
        }
      } else {
        console.error('[RetrievalOrchestrator] Retriever promise rejected:', settled.reason)
      }
    }

    const totalTime = Date.now() - startTime
    console.log(
      `[RetrievalOrchestrator] Completed ${results.length} retrievers in ${totalTime}ms (${results.reduce((sum, r) => sum + r.chunks.length, 0)} total chunks)`
    )

    return results
  }
}
