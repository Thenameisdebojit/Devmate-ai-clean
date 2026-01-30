/**
 * Memory Types
 */

import { KREResponse, NormalizedQuery, ContextChunk } from '../types'
import { GroundedAnswer } from '../generation/types'

export interface MemoryLookupResult {
  queryMemory?: {
    response: KREResponse
    confidence: number
    canReuse: boolean
  }
  contextMemory?: {
    chunks: ContextChunk[]
    qualityScore: number
  }
  userMemory?: {
    preferences: {
      preferredSources: string[]
      topics: string[]
      trustThreshold: number
    }
    knowledgeAssets: Array<{
      assetId: string
      relevanceScore: number
    }>
  }
  projectMemory?: {
    documents: Array<{
      filePath: string
      relevanceScore: number
    }>
    pastAnswers: Array<{
      query: string
      answer: GroundedAnswer
      confidence: number
    }>
    domainContext: {
      domain: string
      commonTerms: string[]
      techStack: string[]
    }
  }
}

export interface MemoryStoreOptions {
  userId: string
  projectId?: string
  query: string
  normalizedQuery: NormalizedQuery
  response: KREResponse
  contextChunks?: ContextChunk[]
}

export interface MemoryConfig {
  queryMemoryTTL: number // days
  contextMemoryTTL: number // days
  queryReuseThreshold: number // confidence threshold
  contextEnrichmentThreshold: number // quality score threshold
  answerReuseThreshold: number // confidence threshold
}
