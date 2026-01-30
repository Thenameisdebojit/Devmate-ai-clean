/**
 * Memory Manager
 * Orchestrates all memory types with unified interface
 */

import { QueryMemory } from './QueryMemory'
import { ContextMemory } from './ContextMemory'
import { UserMemory } from './UserMemory'
import { ProjectMemory } from './ProjectMemory'
import { MemoryLookupResult, MemoryStoreOptions } from './types'
import { KREResponse, NormalizedQuery, ContextChunk } from '../types'
import { BuiltContext } from '../context/types'

export class MemoryManager {
  private queryMemory: QueryMemory
  private contextMemory: ContextMemory
  private userMemory: UserMemory
  private projectMemory: ProjectMemory

  private config = {
    queryReuseThreshold: 0.8,
    contextEnrichmentThreshold: 0.6,
    answerReuseThreshold: 0.85,
  }

  constructor() {
    this.queryMemory = new QueryMemory()
    this.contextMemory = new ContextMemory()
    this.userMemory = new UserMemory()
    this.projectMemory = new ProjectMemory()
  }

  /**
   * Lookup memory for query
   */
  async lookup(
    query: string,
    normalizedQuery: NormalizedQuery,
    userId: string,
    projectId?: string
  ): Promise<MemoryLookupResult> {
    const result: MemoryLookupResult = {}

    // 1. Check Query Memory (exact match)
    const queryResult = await this.queryMemory.get(query, userId, projectId)
    if (queryResult) {
      result.queryMemory = {
        response: queryResult.response,
        confidence: queryResult.confidence,
        canReuse: this.queryMemory.canReuse(queryResult.confidence),
      }
    }

    // 2. Check Context Memory (topic match)
    const topic = normalizedQuery.topic
    const keywords = normalizedQuery.keywords
    if (topic && keywords.length > 0) {
      const contextResult = await this.contextMemory.get(topic, keywords, userId, projectId)
      if (contextResult && this.contextMemory.canEnrich(contextResult.qualityScore)) {
        result.contextMemory = {
          chunks: contextResult.chunks,
          qualityScore: contextResult.qualityScore,
        }
      }
    }

    // 3. Check User Memory (preferences)
    const userMem = await this.userMemory.get(userId)
    if (userMem) {
      result.userMemory = {
        preferences: userMem.preferences,
        knowledgeAssets: userMem.knowledgeAssets.map((ka) => ({
          assetId: ka.assetId,
          relevanceScore: ka.relevanceScore,
        })),
      }
    }

    // 4. Check Project Memory (context)
    if (projectId) {
      const projectMem = await this.projectMemory.get(projectId, userId)
      if (projectMem) {
        result.projectMemory = {
          documents: projectMem.documents.map((d) => ({
            filePath: d.filePath,
            relevanceScore: d.relevanceScore,
          })),
          pastAnswers: projectMem.pastAnswers.map((pa) => ({
            query: pa.query,
            answer: pa.answer,
            confidence: pa.confidence,
          })),
          domainContext: projectMem.domainContext,
        }
      }
    }

    return result
  }

  /**
   * Store results in memory
   */
  async store(options: MemoryStoreOptions): Promise<void> {
    const { userId, projectId, query, normalizedQuery, response, contextChunks } = options

    // Store in Query Memory
    await this.queryMemory.store(query, normalizedQuery, response, userId, projectId)

    // Store in Context Memory if we have chunks
    if (contextChunks && contextChunks.length > 0) {
      const topic = normalizedQuery.topic
      const keywords = normalizedQuery.keywords
      if (topic && keywords.length > 0) {
        // Calculate quality score from response confidence
        const qualityScore = response.confidence

        await this.contextMemory.store(
          topic,
          keywords,
          contextChunks,
          response.sources,
          qualityScore,
          userId,
          projectId
        )
      }
    }

    // Update User Memory
    if (normalizedQuery.topic) {
      await this.userMemory.addTopic(userId, normalizedQuery.topic)
    }
    await this.userMemory.addQueryPattern(userId, query)

    // Update Project Memory
    if (projectId && response.answer) {
      await this.projectMemory.addPastAnswer(
        projectId,
        userId,
        query,
        response.answer,
        response.confidence
      )
    }
  }

  /**
   * Enrich retrieval with memory context
   */
  enrichRetrieval(
    chunks: ContextChunk[],
    memoryResult: MemoryLookupResult
  ): ContextChunk[] {
    let enriched = [...chunks]

    // Add context memory chunks if available
    if (memoryResult.contextMemory) {
      // Merge context memory chunks, avoiding duplicates
      const existingUrls = new Set(chunks.map((c) => c.metadata?.url || ''))
      const newChunks = memoryResult.contextMemory.chunks.filter(
        (c) => !existingUrls.has(c.metadata?.url || '')
      )
      enriched = [...enriched, ...newChunks]
    }

    // Apply user preferences (filter by preferred sources)
    if (memoryResult.userMemory?.preferences.preferredSources.length > 0) {
      const preferred = memoryResult.userMemory.preferences.preferredSources
      enriched = enriched.filter((c) => {
        if (c.source === 'web' && c.metadata?.url) {
          return preferred.some((p) => c.metadata?.url?.includes(p))
        }
        return true
      })
    }

    return enriched
  }

  /**
   * Clear all memory for user/project
   */
  async clear(userId: string, projectId?: string): Promise<void> {
    await Promise.all([
      this.queryMemory.clear(userId, projectId),
      this.contextMemory.clear(userId, projectId),
      this.projectMemory.clear(projectId || '', userId),
    ])
  }

  /**
   * Get memory statistics
   */
  async getStats(userId: string, projectId?: string): Promise<{
    query: any
    context: any
    user: any
    project?: any
  }> {
    const [queryStats, contextStats, userStats] = await Promise.all([
      this.queryMemory.getStats(userId, projectId),
      this.contextMemory.getStats(userId, projectId),
      this.userMemory.getStats(userId),
    ])

    const stats: any = {
      query: queryStats,
      context: contextStats,
      user: userStats,
    }

    if (projectId) {
      stats.project = await this.projectMemory.getStats(projectId, userId)
    }

    return stats
  }
}
