/**
 * Query Memory Service
 * Stores and retrieves past queries with responses
 */

import { createHash } from 'crypto'
import KREQueryMemory, { IKREQueryMemory } from '@/models/KREQueryMemory'
import { KREResponse, NormalizedQuery } from '../types'

export class QueryMemory {
  private config = {
    reuseThreshold: 0.8, // Confidence threshold for reuse
    ttlDays: 30, // Time to live in days
  }

  /**
   * Create hash from query and options
   */
  private createQueryHash(query: string, userId: string, projectId?: string): string {
    const content = `${query}:${userId}:${projectId || ''}`
    return createHash('sha256').update(content).digest('hex')
  }

  /**
   * Get cached query response
   */
  async get(
    query: string,
    userId: string,
    projectId?: string
  ): Promise<{ response: KREResponse; confidence: number } | null> {
    const queryHash = this.createQueryHash(query, userId, projectId)

    const memory = await KREQueryMemory.findOne({
      queryHash,
      userId,
      projectId: projectId || { $exists: false },
    })

    if (!memory) {
      return null
    }

    // Check if expired
    if (memory.expiresAt && memory.expiresAt < new Date()) {
      await memory.deleteOne()
      return null
    }

    // Update usage
    await KREQueryMemory.updateOne(
      { _id: memory._id },
      {
        $inc: { usageCount: 1 },
        $set: { lastUsedAt: new Date() },
      }
    )

    return {
      response: memory.response as KREResponse,
      confidence: memory.confidence,
    }
  }

  /**
   * Store query response
   */
  async store(
    query: string,
    normalizedQuery: NormalizedQuery,
    response: KREResponse,
    userId: string,
    projectId?: string
  ): Promise<void> {
    const queryHash = this.createQueryHash(query, userId, projectId)
    const expiresAt = new Date()
    expiresAt.setDate(expiresAt.getDate() + this.config.ttlDays)

    await KREQueryMemory.findOneAndUpdate(
      {
        queryHash,
        userId,
        projectId: projectId || { $exists: false },
      },
      {
        $set: {
          queryHash,
          normalizedQuery,
          userId,
          projectId,
          response,
          confidence: response.confidence,
          lastUsedAt: new Date(),
          expiresAt,
        },
        $setOnInsert: {
          createdAt: new Date(),
        },
        $inc: { usageCount: 1 },
      },
      {
        upsert: true,
        new: true,
      }
    )
  }

  /**
   * Check if response can be reused (high confidence)
   */
  canReuse(confidence: number): boolean {
    return confidence >= this.config.reuseThreshold
  }

  /**
   * Clear query memory for user/project
   */
  async clear(userId: string, projectId?: string): Promise<void> {
    const filter: any = { userId }
    if (projectId) {
      filter.projectId = projectId
    } else {
      filter.projectId = { $exists: false }
    }

    await KREQueryMemory.deleteMany(filter)
  }

  /**
   * Get memory stats
   */
  async getStats(userId: string, projectId?: string): Promise<{
    count: number
    totalUsage: number
    avgConfidence: number
  }> {
    const filter: any = { userId }
    if (projectId) {
      filter.projectId = projectId
    } else {
      filter.projectId = { $exists: false }
    }

    const memories = await KREQueryMemory.find(filter)
    const count = memories.length
    const totalUsage = memories.reduce((sum, m) => sum + m.usageCount, 0)
    const avgConfidence =
      memories.length > 0
        ? memories.reduce((sum, m) => sum + m.confidence, 0) / memories.length
        : 0

    return {
      count,
      totalUsage,
      avgConfidence,
    }
  }
}
