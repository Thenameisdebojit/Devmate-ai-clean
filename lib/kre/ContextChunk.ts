/**
 * ContextChunk - Unified result structure for all retrieval sources
 */

import { ContextChunk as ContextChunkType, SourceType, ModalityType } from './types'

export class ContextChunk {
  /**
   * Create a ContextChunk from raw data
   */
  static create(data: {
    content: string
    source: SourceType
    url?: string
    page?: number
    confidence: number
    modality: ModalityType
    metadata?: Partial<ContextChunkType['metadata']>
  }): ContextChunkType {
    return {
      content: data.content,
      source: data.source,
      url: data.url,
      page: data.page,
      confidence: Math.max(0, Math.min(1, data.confidence)), // Clamp 0-1
      modality: data.modality,
      metadata: {
        ...data.metadata,
      },
    }
  }

  /**
   * Validate a ContextChunk
   */
  static validate(chunk: ContextChunkType): { valid: boolean; error?: string } {
    if (!chunk.content || chunk.content.trim().length === 0) {
      return { valid: false, error: 'Content is required' }
    }
    if (!chunk.source) {
      return { valid: false, error: 'Source is required' }
    }
    if (chunk.confidence < 0 || chunk.confidence > 1) {
      return { valid: false, error: 'Confidence must be between 0 and 1' }
    }
    if (!chunk.modality) {
      return { valid: false, error: 'Modality is required' }
    }
    return { valid: true }
  }

  /**
   * Normalize confidence score
   */
  static normalizeConfidence(score: number, min: number = 0, max: number = 1): number {
    if (max === min) return 0.5
    return Math.max(0, Math.min(1, (score - min) / (max - min)))
  }
}
