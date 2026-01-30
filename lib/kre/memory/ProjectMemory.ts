/**
 * Project Memory Service
 * Stores project-specific documents, answers, and context
 */

import KREProjectMemory, { IKREProjectMemory } from '@/models/KREProjectMemory'
import { GroundedAnswer } from '../generation/types'

export class ProjectMemory {
  /**
   * Get project memory
   */
  async get(projectId: string, userId: string): Promise<IKREProjectMemory | null> {
    return await KREProjectMemory.findOne({ projectId, userId })
  }

  /**
   * Get or create project memory
   */
  async getOrCreate(projectId: string, userId: string): Promise<IKREProjectMemory> {
    let memory = await KREProjectMemory.findOne({ projectId, userId })

    if (!memory) {
      memory = await KREProjectMemory.create({
        projectId,
        userId,
        documents: [],
        pastAnswers: [],
        domainContext: {
          domain: 'general',
          commonTerms: [],
          techStack: [],
        },
      })
    }

    return memory
  }

  /**
   * Add or update document
   */
  async addDocument(
    projectId: string,
    userId: string,
    filePath: string,
    relevanceScore: number
  ): Promise<void> {
    const memory = await this.getOrCreate(projectId, userId)

    const existingIndex = memory.documents.findIndex((d) => d.filePath === filePath)

    if (existingIndex >= 0) {
      // Update existing
      memory.documents[existingIndex].relevanceScore = relevanceScore
      memory.documents[existingIndex].lastAccessedAt = new Date()
    } else {
      // Add new
      memory.documents.push({
        filePath,
        relevanceScore,
        lastAccessedAt: new Date(),
      })
    }

    memory.updatedAt = new Date()
    await memory.save()
  }

  /**
   * Add past answer
   */
  async addPastAnswer(
    projectId: string,
    userId: string,
    query: string,
    answer: GroundedAnswer,
    confidence: number
  ): Promise<void> {
    const memory = await this.getOrCreate(projectId, userId)

    // Limit to last 100 answers
    memory.pastAnswers.push({
      query,
      answer,
      confidence,
      createdAt: new Date(),
    })

    if (memory.pastAnswers.length > 100) {
      memory.pastAnswers = memory.pastAnswers
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 100)
    }

    memory.updatedAt = new Date()
    await memory.save()
  }

  /**
   * Update domain context
   */
  async updateDomainContext(
    projectId: string,
    userId: string,
    domainContext: {
      domain?: string
      commonTerms?: string[]
      techStack?: string[]
    }
  ): Promise<void> {
    const memory = await this.getOrCreate(projectId, userId)

    if (domainContext.domain) {
      memory.domainContext.domain = domainContext.domain
    }
    if (domainContext.commonTerms) {
      memory.domainContext.commonTerms = [
        ...new Set([...memory.domainContext.commonTerms, ...domainContext.commonTerms]),
      ]
    }
    if (domainContext.techStack) {
      memory.domainContext.techStack = [
        ...new Set([...memory.domainContext.techStack, ...domainContext.techStack]),
      ]
    }

    memory.updatedAt = new Date()
    await memory.save()
  }

  /**
   * Clear project memory
   */
  async clear(projectId: string, userId: string): Promise<void> {
    await KREProjectMemory.deleteOne({ projectId, userId })
  }

  /**
   * Get memory stats
   */
  async getStats(projectId: string, userId: string): Promise<{
    documentsCount: number
    answersCount: number
    domain: string
  }> {
    const memory = await this.get(projectId, userId)

    if (!memory) {
      return {
        documentsCount: 0,
        answersCount: 0,
        domain: 'general',
      }
    }

    return {
      documentsCount: memory.documents.length,
      answersCount: memory.pastAnswers.length,
      domain: memory.domainContext.domain,
    }
  }
}
