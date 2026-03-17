/**
 * Chunk Enricher for KRE General Domain
 * Adds metadata to chunks for better retrieval
 */

import { Chunk } from './SemanticChunker'
import { ContextChunk } from '../types'

export class ChunkEnricher {
  /**
   * Enrich chunk with additional metadata
   */
  enrich(chunk: Chunk, documentMetadata: {
    title?: string
    url?: string
    domain?: string
    publishedDate?: string
    authorityScore?: number
    sectionTitle?: string
  }): ContextChunk {
    // Domain isolation: ensure General domain
    const domain = documentMetadata.domain || 'general'

    return {
      content: chunk.content,
      source: 'kb' as const,
      url: documentMetadata.url || chunk.metadata.url,
      confidence: 0.8, // Default confidence
      modality: 'text' as const,
      metadata: {
        title: documentMetadata.title || chunk.metadata.title,
        url: documentMetadata.url || chunk.metadata.url,
        domain: 'general', // Enforce domain isolation
        publishedAt: documentMetadata.publishedDate 
          ? new Date(documentMetadata.publishedDate)
          : undefined,
        authorityScore: documentMetadata.authorityScore || chunk.metadata.authorityScore,
        chunkId: chunk.chunkId,
        pageNumber: chunk.position + 1,
        sectionTitle: documentMetadata.sectionTitle || chunk.metadata.sectionTitle,
        // Position information
        position: chunk.position,
        totalChunks: chunk.totalChunks,
        // Context information
        precedingContext: chunk.precedingContext,
        followingContext: chunk.followingContext,
      },
    }
  }

  /**
   * Enrich multiple chunks
   */
  enrichBatch(
    chunks: Chunk[],
    documentMetadata: {
      title?: string
      url?: string
      domain?: string
      publishedDate?: string
      authorityScore?: number
    }
  ): ContextChunk[] {
    return chunks.map(chunk => this.enrich(chunk, documentMetadata))
  }
}
