/**
 * Context Fuser
 * Merges contexts from multiple retrieval hops
 */

import { BuiltContext } from '../context/types'
import { ContextChunk } from '../types'
import { KREResponse } from '../types'

export interface FusedContext {
  context: BuiltContext
  hopChain: HopInfo[]
}

export interface HopInfo {
  hopNumber: number
  query: string
  chunksRetrieved: number
  confidence: number
}

export class ContextFuser {
  /**
   * Fuse contexts from multiple hops
   */
  fuse(
    hopResults: Map<number, KREResponse>,
    subQueries: Array<{ id: number; query: string }>
  ): FusedContext {
    const allChunks: ContextChunk[] = []
    const allCitations: any[] = []
    const hopChain: HopInfo[] = []

    // Collect chunks and citations from all hops
    for (const [hopId, response] of hopResults.entries()) {
      const subQuery = subQueries.find(q => q.id === hopId)
      
      hopChain.push({
        hopNumber: hopId,
        query: subQuery?.query || '',
        chunksRetrieved: response.chunks.length,
        confidence: response.confidence,
      })

      allChunks.push(...response.chunks)
      
      if (response.context?.citations) {
        allCitations.push(...response.context.citations)
      }
    }

    // Deduplicate chunks by URL/content hash
    const uniqueChunks = this.deduplicateChunks(allChunks)
    const uniqueCitations = this.deduplicateCitations(allCitations)

    // Build fused context
    const fusedContext: BuiltContext = {
      contextText: uniqueChunks
        .slice(0, 20) // Limit to top 20 chunks
        .map((chunk, idx) => `[${idx + 1}] ${chunk.content}`)
        .join('\n\n'),
      citations: uniqueCitations.slice(0, 20),
      confidence: Math.max(...Array.from(hopResults.values()).map(r => r.confidence)),
      tokenCount: uniqueChunks.reduce((sum, chunk) => sum + chunk.content.length, 0),
      qualityScore: this.calculateQualityScore(uniqueChunks, uniqueCitations),
      sources: {
        web: uniqueChunks.filter(c => c.source === 'web').length,
        kb: uniqueChunks.filter(c => c.source === 'kb').length,
        workspace: uniqueChunks.filter(c => c.source === 'workspace').length,
        image: uniqueChunks.filter(c => c.source === 'image').length,
      },
      metadata: {
        afterPacking: uniqueChunks.length,
        hops: hopChain.length,
      },
    }

    return {
      context: fusedContext,
      hopChain,
    }
  }

  /**
   * Deduplicate chunks
   */
  private deduplicateChunks(chunks: ContextChunk[]): ContextChunk[] {
    const seen = new Set<string>()
    const unique: ContextChunk[] = []

    for (const chunk of chunks) {
      const key = chunk.url || chunk.content.substring(0, 100)
      if (!seen.has(key)) {
        seen.add(key)
        unique.push(chunk)
      }
    }

    return unique
  }

  /**
   * Deduplicate citations
   */
  private deduplicateCitations(citations: any[]): any[] {
    const seen = new Set<string>()
    const unique: any[] = []

    for (const citation of citations) {
      const key = citation.url || citation.fileName || citation.id?.toString()
      if (!seen.has(key)) {
        seen.add(key)
        unique.push(citation)
      }
    }

    return unique
  }

  /**
   * Calculate quality score for fused context
   */
  private calculateQualityScore(chunks: ContextChunk[], citations: any[]): number {
    // Simple quality score based on chunk count and citation coverage
    const chunkScore = Math.min(chunks.length / 10, 1.0)
    const citationScore = Math.min(citations.length / 5, 1.0)
    return (chunkScore + citationScore) / 2
  }
}
