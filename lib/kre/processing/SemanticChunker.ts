/**
 * Semantic Chunker for KRE General Domain
 * Intelligent chunking that preserves context
 */

export interface ChunkMetadata {
  title?: string
  url?: string
  domain?: string
  publishedDate?: string
  authorityScore?: number
  [key: string]: any
}

export interface Chunk {
  chunkId: string
  content: string
  position: number
  totalChunks: number
  precedingContext?: string
  followingContext?: string
  metadata: ChunkMetadata
}

export class SemanticChunker {
  private chunkSize: number = 800 // tokens (approximate)
  private chunkOverlap: number = 200 // tokens
  private minChunkSize: number = 200 // tokens

  /**
   * Chunk document with semantic awareness
   * Uses recursive splitting: paragraph -> sentence -> word
   */
  async chunk(
    text: string,
    metadata: ChunkMetadata = {}
  ): Promise<Chunk[]> {
    // Step 1: Split by paragraphs (natural boundaries)
    const paragraphs = text.split(/\n\n+/).filter(p => p.trim().length > 0)
    
    // Step 2: If paragraphs are too large, split by sentences
    const segments: string[] = []
    for (const para of paragraphs) {
      const paraTokens = this.estimateTokens(para)
      if (paraTokens > this.chunkSize) {
        // Split paragraph into sentences
        const sentences = this.splitIntoSentences(para)
        segments.push(...sentences)
      } else {
        segments.push(para)
      }
    }

    // Step 3: Build chunks with overlap
    const chunks: Chunk[] = []
    let currentChunk = ''
    let currentTokens = 0
    let chunkIndex = 0

    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i].trim()
      const segmentTokens = this.estimateTokens(segment)

      // If adding this segment would exceed chunk size, finalize current chunk
      if (currentTokens + segmentTokens > this.chunkSize && currentChunk.length > 0) {
        // Finalize current chunk
        chunks.push(this.createChunk(
          currentChunk.trim(),
          chunkIndex++,
          chunks.length + 1, // Will be updated
          i > 0 ? segments[i - 1] : undefined,
          i < segments.length - 1 ? segments[i + 1] : undefined,
          metadata
        ))

        // Start new chunk with overlap
        const overlap = this.getOverlap(currentChunk)
        currentChunk = overlap + (overlap ? '\n\n' : '') + segment
        currentTokens = this.estimateTokens(currentChunk)
      } else {
        // Add segment to current chunk
        if (currentChunk) {
          currentChunk += '\n\n' + segment
        } else {
          currentChunk = segment
        }
        currentTokens += segmentTokens
      }
    }

    // Add final chunk
    if (currentChunk.trim().length > 0) {
      chunks.push(this.createChunk(
        currentChunk.trim(),
        chunkIndex,
        chunks.length + 1,
        chunks.length > 0 ? segments[segments.length - 2] : undefined,
        undefined,
        metadata
      ))
    }

    // Update total chunks count
    chunks.forEach(chunk => {
      chunk.totalChunks = chunks.length
    })

    // Merge small chunks
    return this.mergeSmallChunks(chunks)
  }

  /**
   * Split text into sentences (recursive splitting)
   */
  private splitIntoSentences(text: string): string[] {
    // Simple sentence splitting (can be enhanced with NLP library)
    const sentences = text
      .replace(/([.!?])\s+/g, '$1|SPLIT|')
      .split('|SPLIT|')
      .map(s => s.trim())
      .filter(s => s.length > 0)
    
    return sentences
  }

  /**
   * Create chunk object
   */
  private createChunk(
    content: string,
    position: number,
    totalChunks: number,
    precedingContext?: string,
    followingContext?: string,
    metadata: ChunkMetadata = {}
  ): Chunk {
    return {
      chunkId: `${metadata.url || 'chunk'}-${position}-${Date.now()}`,
      content,
      position,
      totalChunks,
      precedingContext: precedingContext ? precedingContext.slice(-100) : undefined, // Last 100 chars
      followingContext: followingContext ? followingContext.substring(0, 100) : undefined, // First 100 chars
      metadata: {
        ...metadata,
        domain: 'general', // Enforce domain isolation
      },
    }
  }

  /**
   * Estimate token count (rough approximation)
   */
  private estimateTokens(text: string): number {
    // Rough estimate: 1 token ≈ 4 characters
    return Math.ceil(text.length / 4)
  }

  /**
   * Get overlap text from end of chunk
   */
  private getOverlap(chunk: string): string {
    const tokens = chunk.split(/\s+/)
    const overlapTokens = tokens.slice(-Math.floor(this.chunkOverlap / 4)) // Approximate
    return overlapTokens.join(' ')
  }

  /**
   * Merge small chunks with adjacent chunks
   */
  private mergeSmallChunks(chunks: Chunk[]): Chunk[] {
    const merged: Chunk[] = []
    
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i]
      const tokens = this.estimateTokens(chunk.content)

      // If chunk is too small and not the last chunk, try to merge with next
      if (tokens < this.minChunkSize && i < chunks.length - 1) {
        const nextChunk = chunks[i + 1]
        const combinedTokens = tokens + this.estimateTokens(nextChunk.content)

        // If combined is still within limit, merge
        if (combinedTokens <= this.chunkSize) {
          merged.push({
            ...chunk,
            content: chunk.content + '\n\n' + nextChunk.content,
            followingContext: nextChunk.followingContext,
            totalChunks: chunks.length - 1, // One less after merge
          })
          i++ // Skip next chunk
          continue
        }
      }

      merged.push(chunk)
    }

    // Update positions and total
    merged.forEach((chunk, index) => {
      chunk.position = index
      chunk.totalChunks = merged.length
    })

    return merged
  }
}
