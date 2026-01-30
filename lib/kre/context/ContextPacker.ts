/**
 * Context Packer
 * Compresses similar chunks, summarizes long ones, fits into token budget
 */

import { ContextChunk } from '../ContextChunk'
import { getKREConfig } from '../config'

export interface PackingResult {
  chunks: ContextChunk[]
  tokenCount: number
  compressed: number
  summarized: number
}

export class ContextPacker {
  private config = getKREConfig()
  private maxTokens: number = 8000 // Default context budget
  private avgTokensPerChunk: number = 200 // Estimate

  /**
   * Pack chunks into token budget
   */
  async pack(chunks: ContextChunk[], maxTokens?: number): Promise<PackingResult> {
    const budget = maxTokens || this.maxTokens
    const targetChunks = Math.floor(budget / this.avgTokensPerChunk)

    if (chunks.length <= targetChunks) {
      // Already within budget
      const tokenCount = this.estimateTokens(chunks)
      return {
        chunks,
        tokenCount,
        compressed: 0,
        summarized: 0,
      }
    }

    // Take top N chunks
    let packed = chunks.slice(0, targetChunks)
    let compressed = 0
    let summarized = 0

    // Compress similar chunks
    packed = await this.compressSimilar(packed)
    compressed = chunks.length - packed.length

    // Summarize long chunks if still over budget
    let tokenCount = this.estimateTokens(packed)
    if (tokenCount > budget) {
      packed = await this.summarizeLongChunks(packed, budget)
      summarized = packed.filter(c => c.metadata.summarized).length
      tokenCount = this.estimateTokens(packed)
    }

    console.log(
      `[ContextPacker] Packed ${chunks.length} → ${packed.length} chunks (${tokenCount} tokens, compressed: ${compressed}, summarized: ${summarized})`
    )

    return {
      chunks: packed,
      tokenCount,
      compressed,
      summarized,
    }
  }

  /**
   * Compress similar chunks by merging them
   */
  private async compressSimilar(chunks: ContextChunk[]): Promise<ContextChunk[]> {
    const compressed: ContextChunk[] = []
    const used = new Set<number>()

    for (let i = 0; i < chunks.length; i++) {
      if (used.has(i)) continue

      let merged = chunks[i]
      const similar: number[] = []

      // Find similar chunks
      for (let j = i + 1; j < chunks.length; j++) {
        if (used.has(j)) continue

        if (this.areSimilar(merged, chunks[j])) {
          similar.push(j)
        }
      }

      // Merge similar chunks
      if (similar.length > 0) {
        const toMerge = [merged, ...similar.map(idx => chunks[idx])]
        merged = this.mergeChunks(toMerge)
        similar.forEach(idx => used.add(idx))
      }

      compressed.push(merged)
      used.add(i)
    }

    return compressed
  }

  /**
   * Check if two chunks are similar enough to merge
   */
  private areSimilar(chunk1: ContextChunk, chunk2: ContextChunk): boolean {
    // Must be from same source
    if (chunk1.source !== chunk2.source) return false

    // Must have similar content (simple overlap check)
    const words1 = new Set(chunk1.content.toLowerCase().split(/\s+/))
    const words2 = new Set(chunk2.content.toLowerCase().split(/\s+/))

    const intersection = new Set([...words1].filter(x => words2.has(x)))
    const union = new Set([...words1, ...words2])

    const similarity = union.size > 0 ? intersection.size / union.size : 0
    return similarity > 0.5 // 50% word overlap
  }

  /**
   * Merge multiple chunks into one
   */
  private mergeChunks(chunks: ContextChunk[]): ContextChunk {
    if (chunks.length === 1) return chunks[0]

    // Combine content (deduplicate sentences)
    const sentences = new Set<string>()
    for (const chunk of chunks) {
      const chunkSentences = chunk.content.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 0)
      chunkSentences.forEach(s => sentences.add(s))
    }

    const mergedContent = Array.from(sentences).join('. ') + '.'

    // Use highest confidence and authority
    const maxConfidence = Math.max(...chunks.map(c => c.confidence))
    const maxAuthority = Math.max(...chunks.map(c => c.metadata.authorityScore || 0.5))

    // Combine metadata
    const mergedMetadata = {
      ...chunks[0].metadata,
      authorityScore: maxAuthority,
      mergedFrom: chunks.length,
    }

    return {
      ...chunks[0],
      content: mergedContent,
      confidence: maxConfidence,
      metadata: mergedMetadata,
    }
  }

  /**
   * Summarize long chunks to fit budget
   */
  private async summarizeLongChunks(chunks: ContextChunk[], budget: number): Promise<ContextChunk[]> {
    const summarized: ContextChunk[] = []
    let currentTokens = 0

    for (const chunk of chunks) {
      const chunkTokens = this.estimateChunkTokens(chunk)
      const remainingBudget = budget - currentTokens

      if (currentTokens + chunkTokens <= budget) {
        // Fits in budget
        summarized.push(chunk)
        currentTokens += chunkTokens
      } else if (remainingBudget > 100) {
        // Can fit summarized version
        const summary = this.summarizeText(chunk.content, remainingBudget)
        summarized.push({
          ...chunk,
          content: summary,
          metadata: {
            ...chunk.metadata,
            summarized: true,
            originalLength: chunk.content.length,
          },
        })
        currentTokens += this.estimateTokens([{ content: summary } as ContextChunk])
      }
      // Otherwise, skip this chunk
    }

    return summarized
  }

  /**
   * Summarize text (simple truncation + key sentence extraction)
   */
  private summarizeText(text: string, maxTokens: number): string {
    const maxChars = maxTokens * 4 // Rough estimate: 1 token ≈ 4 chars

    if (text.length <= maxChars) {
      return text
    }

    // Extract key sentences (first, last, and those with important keywords)
    const sentences = text.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 0)

    if (sentences.length <= 3) {
      // Too few sentences, just truncate
      return text.substring(0, maxChars) + '...'
    }

    // Take first sentence, last sentence, and middle sentences if space allows
    const keySentences = [
      sentences[0], // First
      ...sentences.slice(1, -1).slice(0, 3), // Middle (up to 3)
      sentences[sentences.length - 1], // Last
    ]

    let summary = keySentences.join('. ') + '.'
    if (summary.length > maxChars) {
      summary = summary.substring(0, maxChars) + '...'
    }

    return summary
  }

  /**
   * Estimate token count for chunks
   */
  private estimateTokens(chunks: ContextChunk[]): number {
    return chunks.reduce((sum, chunk) => sum + this.estimateChunkTokens(chunk), 0)
  }

  /**
   * Estimate tokens for a single chunk
   */
  private estimateChunkTokens(chunk: ContextChunk): number {
    // Rough estimate: 1 token ≈ 4 characters
    return Math.ceil(chunk.content.length / 4)
  }
}
