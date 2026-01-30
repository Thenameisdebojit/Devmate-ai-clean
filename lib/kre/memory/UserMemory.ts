/**
 * User Memory Service
 * Stores user preferences, topics, and patterns for personalization
 */

import KREUserMemory, { IKREUserMemory } from '@/models/KREUserMemory'

export class UserMemory {
  /**
   * Get user memory
   */
  async get(userId: string): Promise<IKREUserMemory | null> {
    return await KREUserMemory.findOne({ userId })
  }

  /**
   * Get or create user memory
   */
  async getOrCreate(userId: string): Promise<IKREUserMemory> {
    let memory = await KREUserMemory.findOne({ userId })

    if (!memory) {
      memory = await KREUserMemory.create({
        userId,
        preferences: {
          preferredSources: [],
          topics: [],
          trustThreshold: 0.6,
        },
        knowledgeAssets: [],
        queryPatterns: [],
      })
    }

    return memory
  }

  /**
   * Update user preferences
   */
  async updatePreferences(
    userId: string,
    preferences: {
      preferredSources?: string[]
      topics?: string[]
      trustThreshold?: number
    }
  ): Promise<void> {
    await KREUserMemory.findOneAndUpdate(
      { userId },
      {
        $set: {
          'preferences.preferredSources': preferences.preferredSources,
          'preferences.topics': preferences.topics,
          'preferences.trustThreshold': preferences.trustThreshold,
          updatedAt: new Date(),
        },
      },
      { upsert: true }
    )
  }

  /**
   * Add or update knowledge asset
   */
  async addKnowledgeAsset(
    userId: string,
    assetId: string,
    relevanceScore: number
  ): Promise<void> {
    const memory = await this.getOrCreate(userId)

    const existingIndex = memory.knowledgeAssets.findIndex(
      (ka) => ka.assetId === assetId
    )

    if (existingIndex >= 0) {
      // Update existing
      memory.knowledgeAssets[existingIndex].relevanceScore = relevanceScore
      memory.knowledgeAssets[existingIndex].lastUsedAt = new Date()
    } else {
      // Add new
      memory.knowledgeAssets.push({
        assetId,
        relevanceScore,
        lastUsedAt: new Date(),
      })
    }

    memory.updatedAt = new Date()
    await memory.save()
  }

  /**
   * Add or update query pattern
   */
  async addQueryPattern(userId: string, pattern: string): Promise<void> {
    const memory = await this.getOrCreate(userId)

    const existingIndex = memory.queryPatterns.findIndex((qp) => qp.pattern === pattern)

    if (existingIndex >= 0) {
      // Update existing
      memory.queryPatterns[existingIndex].frequency += 1
      memory.queryPatterns[existingIndex].lastUsedAt = new Date()
    } else {
      // Add new
      memory.queryPatterns.push({
        pattern,
        frequency: 1,
        lastUsedAt: new Date(),
      })
    }

    memory.updatedAt = new Date()
    await memory.save()
  }

  /**
   * Add topic to user preferences
   */
  async addTopic(userId: string, topic: string): Promise<void> {
    const memory = await this.getOrCreate(userId)

    if (!memory.preferences.topics.includes(topic)) {
      memory.preferences.topics.push(topic)
      memory.updatedAt = new Date()
      await memory.save()
    }
  }

  /**
   * Clear user memory
   */
  async clear(userId: string): Promise<void> {
    await KREUserMemory.deleteOne({ userId })
  }

  /**
   * Get memory stats
   */
  async getStats(userId: string): Promise<{
    topicsCount: number
    assetsCount: number
    patternsCount: number
  }> {
    const memory = await this.get(userId)

    if (!memory) {
      return {
        topicsCount: 0,
        assetsCount: 0,
        patternsCount: 0,
      }
    }

    return {
      topicsCount: memory.preferences.topics.length,
      assetsCount: memory.knowledgeAssets.length,
      patternsCount: memory.queryPatterns.length,
    }
  }
}
