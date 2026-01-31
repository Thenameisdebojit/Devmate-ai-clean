/**
 * Context Builder Types
 */

import { ContextChunk, NormalizedQuery } from '../types'

export interface Citation {
  id: string
  source: ContextChunk['source']
  url?: string
  fileName?: string
  page?: number
  lineNumber?: number
  imageUrl?: string
  snippet: string
  confidence: number
}

export interface CitationMapping {
  sentence: string
  citationIds: string[]
  startIndex: number
  endIndex: number
}

export interface BuiltContext {
  contextText: string
  citations: Citation[]
  citationMappings: CitationMapping[]
  confidence: number
  qualityScore: number // 0-1, computed quality metric
  sources: {
    web: number
    kb: number
    workspace: number
    image: number
  }
  tokenCount: number
  metadata: {
    originalChunks: number
    afterDeduplication: number
    afterCredibility: number
    afterPacking: number
  }
}

export interface DeduplicationResult {
  chunks: ContextChunk[]
  removed: number
}

export interface CredibilityResult {
  chunks: ContextChunk[]
  removed: number
  reasons: Map<string, string> // chunkId -> reason
}
