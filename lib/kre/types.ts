/**
 * Core types for Knowledge Retrieval Engine (KRE)
 */

export type SourceType = 'web' | 'kb' | 'workspace' | 'image'
export type ModalityType = 'text' | 'pdf' | 'image'

export interface ContextChunk {
  content: string
  source: SourceType
  url?: string
  page?: number
  confidence: number
  modality: ModalityType
  metadata: {
    fileName?: string
    publishedAt?: Date
    authorityScore?: number
    projectId?: string
    filePath?: string
    chunkId?: string
    pageNumber?: number
    sectionTitle?: string
    // Web-specific
    domain?: string
    // Workspace-specific
    lineNumber?: number
    functionName?: string
    className?: string
    // Image-specific
    imageUrl?: string
    caption?: string
    // Context Builder metadata
    summarized?: boolean
    originalLength?: number
    mergedFrom?: number
  }
}

export interface NormalizedQuery {
  originalQuery: string
  intent: 'factual' | 'code' | 'explanation' | 'search' | 'mixed'
  topic: string
  depth: 'basic' | 'intermediate' | 'advanced'
  domains: string[]
  keywords: string[]
  synonyms: string[]
  subQueries: string[]
  queryType: 'factual' | 'code' | 'explanation'
}

export interface KREResponse {
  query: string
  normalizedQuery: NormalizedQuery
  chunks: ContextChunk[] // Top 10 (or reconstructed from context)
  confidence: number
  sources: {
    web: number
    kb: number
    workspace: number
    image: number
  }
  executionTime: number
  context?: import('./context/types').BuiltContext // Phase 2: Built context
  answer?: import('./generation/types').GroundedAnswer // Phase 3: Grounded answer
  /** Unique id for this answer; used for "Was this accurate?" feedback (Phase 2 production). */
  answerId?: string
}

export interface RetrieverResult {
  chunks: ContextChunk[]
  source: SourceType
  executionTime: number
  error?: string
}
