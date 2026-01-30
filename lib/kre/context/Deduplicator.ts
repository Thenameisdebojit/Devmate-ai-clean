/**
 * Deduplication Engine
 * Removes near-duplicate chunks using cosine similarity on embeddings
 */

import { ContextChunk } from '../ContextChunk'
import { DeduplicationResult } from './types'
import { EmbeddingService } from '../../rag/EmbeddingService'

export class Deduplicator {
  private embeddingService: EmbeddingService
  private similarityThreshold: number = 0.9

  constructor() {
    this.embeddingService = new EmbeddingService()
  }

  /**
   * Remove near-duplicate chunks
   */
  async deduplicate(chunks: ContextChunk[]): Promise<DeduplicationResult> {
    if (chunks.length === 0) {
      return { chunks: [], removed: 0 }
    }

    // Generate embeddings for all chunks
    const embeddings = await Promise.all(
      chunks.map(chunk => this.embeddingService.embedText(chunk.content))
    )

    // Track which chunks to keep
    const keep: boolean[] = new Array(chunks.length).fill(true)
    let removed = 0

    // Compare each pair
    for (let i = 0; i < chunks.length; i++) {
      if (!keep[i]) continue // Already marked for removal

      for (let j = i + 1; j < chunks.length; j++) {
        if (!keep[j]) continue

        const similarity = this.cosineSimilarity(embeddings[i], embeddings[j])

        if (similarity >= this.similarityThreshold) {
          // Keep the one with higher authority/confidence
          const keepI = this.shouldKeep(chunks[i], chunks[j])
          if (keepI) {
            keep[j] = false
            removed++
          } else {
            keep[i] = false
            removed++
            break // i is removed, move to next
          }
        }
      }
    }

    const deduplicated = chunks.filter((_, index) => keep[index])

    console.log(`[Deduplicator] Removed ${removed} duplicate chunks (${chunks.length} → ${deduplicated.length})`)
    return { chunks: deduplicated, removed }
  }

  /**
   * Determine which chunk to keep when duplicates found
   */
  private shouldKeep(chunk1: ContextChunk, chunk2: ContextChunk): boolean {
    // Prefer higher confidence
    if (Math.abs(chunk1.confidence - chunk2.confidence) > 0.1) {
      return chunk1.confidence > chunk2.confidence
    }

    // Prefer higher authority
    const auth1 = chunk1.metadata.authorityScore || 0.5
    const auth2 = chunk2.metadata.authorityScore || 0.5
    if (Math.abs(auth1 - auth2) > 0.1) {
      return auth1 > auth2
    }

    // Prefer more recent
    if (chunk1.metadata.publishedAt && chunk2.metadata.publishedAt) {
      return chunk1.metadata.publishedAt > chunk2.metadata.publishedAt
    }
    if (chunk1.metadata.publishedAt) return true
    if (chunk2.metadata.publishedAt) return false

    // Prefer longer content (more information)
    return chunk1.content.length > chunk2.content.length
  }

  /**
   * Calculate cosine similarity between two vectors
   */
  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0

    let dotProduct = 0
    let normA = 0
    let normB = 0

    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i]
      normA += a[i] * a[i]
      normB += b[i] * b[i]
    }

    const denominator = Math.sqrt(normA) * Math.sqrt(normB)
    return denominator > 0 ? dotProduct / denominator : 0
  }
}
