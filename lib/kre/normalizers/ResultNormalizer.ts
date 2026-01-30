/**
 * Result Normalizer
 * Converts all retriever results to unified ContextChunk format
 */

import { ContextChunk } from '../ContextChunk'
import { RetrieverResult } from '../types'

export class ResultNormalizer {
  /**
   * Normalize retriever results
   */
  normalize(results: RetrieverResult[]): ContextChunk[] {
    const allChunks: ContextChunk[] = []

    for (const result of results) {
      // Results are already in ContextChunk format from retrievers
      // Just validate and add
      for (const chunk of result.chunks) {
        const validation = ContextChunk.validate(chunk)
        if (validation.valid) {
          allChunks.push(chunk)
        } else {
          console.warn('[ResultNormalizer] Invalid chunk skipped:', validation.error)
        }
      }
    }

    // Normalize confidence scores (ensure they're in 0-1 range)
    return allChunks.map(chunk => ({
      ...chunk,
      confidence: ContextChunk.normalizeConfidence(chunk.confidence),
    }))
  }

  /**
   * Deduplicate chunks by content similarity
   */
  deduplicate(chunks: ContextChunk[], similarityThreshold: number = 0.9): ContextChunk[] {
    const unique: ContextChunk[] = []
    const seen: Set<string> = new Set()

    for (const chunk of chunks) {
      // Create a signature for deduplication
      const signature = this.createSignature(chunk)

      // Check if similar chunk already exists
      let isDuplicate = false
      for (const existing of unique) {
        const existingSignature = this.createSignature(existing)
        const similarity = this.calculateSimilarity(signature, existingSignature)

        if (similarity >= similarityThreshold) {
          isDuplicate = true
          // Keep the one with higher confidence
          if (chunk.confidence > existing.confidence) {
            const index = unique.indexOf(existing)
            unique[index] = chunk
          }
          break
        }
      }

      if (!isDuplicate) {
        unique.push(chunk)
        seen.add(signature)
      }
    }

    return unique
  }

  /**
   * Create a signature for a chunk (for deduplication)
   */
  private createSignature(chunk: ContextChunk): string {
    // Use URL if available (web sources)
    if (chunk.url) {
      return `url:${chunk.url}`
    }

    // Use file path if available (workspace)
    if (chunk.metadata.filePath) {
      return `file:${chunk.metadata.filePath}:${chunk.metadata.lineNumber || 0}`
    }

    // Use chunk ID if available (KB)
    if (chunk.metadata.chunkId) {
      return `chunk:${chunk.metadata.chunkId}`
    }

    // Fallback: use content hash (first 100 chars)
    return `content:${chunk.content.substring(0, 100).toLowerCase()}`
  }

  /**
   * Calculate similarity between two signatures
   */
  private calculateSimilarity(sig1: string, sig2: string): number {
    if (sig1 === sig2) return 1.0

    // If same type (url, file, chunk), check exact match
    const type1 = sig1.split(':')[0]
    const type2 = sig2.split(':')[0]

    if (type1 === type2 && type1 !== 'content') {
      return sig1 === sig2 ? 1.0 : 0.0
    }

    // For content signatures, use simple string similarity
    if (type1 === 'content' && type2 === 'content') {
      const content1 = sig1.substring(8) // Remove "content:" prefix
      const content2 = sig2.substring(8)
      return this.stringSimilarity(content1, content2)
    }

    return 0.0
  }

  /**
   * Simple string similarity (Jaccard-like)
   */
  private stringSimilarity(str1: string, str2: string): number {
    const words1 = new Set(str1.toLowerCase().split(/\s+/))
    const words2 = new Set(str2.toLowerCase().split(/\s+/))

    const intersection = new Set([...words1].filter(x => words2.has(x)))
    const union = new Set([...words1, ...words2])

    return union.size > 0 ? intersection.size / union.size : 0
  }
}
