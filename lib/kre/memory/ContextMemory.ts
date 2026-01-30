/**
 * Context Memory Service
 * Stores and retrieves context chunks by topic
 */

import KREContextMemory, { IKREContextMemory } from '@/models/KREContextMemory'
import { ContextChunk, NormalizedQuery } from '../types'

export class ContextMemory {
  private config = {
    enrichmentThreshold: 0.6, // Quality score threshold
    ttlDays: 90, // Time to live in days
    maxChunksPerTopic: 50, // Maximum chunks to store per topic
  }

  /**
   * Get context chunks for topic
   */
  async get(
    topic: string,
    keywords: string[],
    userId: string,
    projectId?: string
  ): Promise<{ chunks: ContextChunk[]; qualityScore: number } | null> {
    // Find by topic and keywords
    const memory = await KREContextMemory.findOne({
      topic: { $regex: new RegExp(topic, 'i') },
      keywords: { $in: keywords },
      userId,
      projectId: projectId || { $exists: false },
    }).sort({ qualityScore: -1 })

    if (!memory) {
      return null
    }

    // Check if expired
    if (memory.expiresAt && memory.expiresAt < new Date()) {
      await memory.deleteOne()
      return null
    }

    // Update usage
    await KREContextMemory.updateOne(
      { _id: memory._id },
      {
        $inc: { usageCount: 1 },
        $set: { lastUpdatedAt: new Date() },
      }
    )

    return {
      chunks: memory.chunks as ContextChunk[],
      qualityScore: memory.qualityScore,
    }
  }

  /**
   * Store context chunks for topic
   */
  async store(
    topic: string,
    keywords: string[],
    chunks: ContextChunk[],
    sources: {
      web: number
      kb: number
      workspace: number
      image: number
    },
    qualityScore: number,
    userId: string,
    projectId?: string
  ): Promise<void> {
    // Limit chunks
    const limitedChunks = chunks.slice(0, this.config.maxChunksPerTopic)

    const expiresAt = new Date()
    expiresAt.setDate(expiresAt.getDate() + this.config.ttlDays)

    // Find existing or create new
    const existing = await KREContextMemory.findOne({
      topic: { $regex: new RegExp(topic, 'i') },
      userId,
      projectId: projectId || { $exists: false },
    })

    if (existing) {
      // Update if quality is better
      if (qualityScore > existing.qualityScore) {
        await KREContextMemory.updateOne(
          { _id: existing._id },
          {
            $set: {
              keywords: [...new Set([...existing.keywords, ...keywords])],
              chunks: limitedChunks,
              sources,
              qualityScore,
              lastUpdatedAt: new Date(),
              expiresAt,
            },
            $inc: { usageCount: 1 },
          }
        )
      } else {
        // Just update usage
        await KREContextMemory.updateOne(
          { _id: existing._id },
          {
            $inc: { usageCount: 1 },
            $set: { lastUpdatedAt: new Date() },
          }
        )
      }
    } else {
      // Create new
      await KREContextMemory.create({
        topic,
        keywords: [...new Set(keywords)],
        userId,
        projectId,
        chunks: limitedChunks,
        sources,
        qualityScore,
        usageCount: 1,
        lastUpdatedAt: new Date(),
        expiresAt,
      })
    }
  }

  /**
   * Check if context can be used for enrichment
   */
  canEnrich(qualityScore: number): boolean {
    return qualityScore >= this.config.enrichmentThreshold
  }

  /**
   * Clear context memory for user/project
   */
  async clear(userId: string, projectId?: string): Promise<void> {
    const filter: any = { userId }
    if (projectId) {
      filter.projectId = projectId
    } else {
      filter.projectId = { $exists: false }
    }

    await KREContextMemory.deleteMany(filter)
  }

  /**
   * Get memory stats
   */
  async getStats(userId: string, projectId?: string): Promise<{
    count: number
    totalChunks: number
    avgQualityScore: number
  }> {
    const filter: any = { userId }
    if (projectId) {
      filter.projectId = projectId
    } else {
      filter.projectId = { $exists: false }
    }

    const memories = await KREContextMemory.find(filter)
    const count = memories.length
    const totalChunks = memories.reduce((sum, m) => sum + m.chunks.length, 0)
    const avgQualityScore =
      memories.length > 0
        ? memories.reduce((sum, m) => sum + m.qualityScore, 0) / memories.length
        : 0

    return {
      count,
      totalChunks,
      avgQualityScore,
    }
  }
}
