/**
 * Hybrid Search Fusion
 * Combines BM25 and Vector search results using Reciprocal Rank Fusion (RRF)
 */

import { ContextChunk } from '../types'

export interface SearchResult {
  chunk: ContextChunk
  bm25Rank?: number
  vectorRank?: number
  rrfScore: number
}

export class HybridSearchFusion {
  private k: number // RRF constant (default: 60)

  constructor(k: number = 60) {
    this.k = k
  }

  /**
   * Fuse BM25 and Vector search results using Reciprocal Rank Fusion
   * 
   * Formula: RRF_score = Σ(1 / (k + rank_i))
   * where k = 60 (standard constant)
   * 
   * @param bm25Results BM25 search results (from Elasticsearch)
   * @param vectorResults Vector search results (from Weaviate or MongoDB)
   * @param limit Maximum number of results to return
   * @returns Fused and ranked results
   */
  fuse(
    bm25Results: ContextChunk[],
    vectorResults: ContextChunk[],
    limit: number = 20
  ): ContextChunk[] {
    // Create a map to track results by URL (for deduplication)
    const resultMap = new Map<string, SearchResult>()

    // Process BM25 results
    bm25Results.forEach((chunk, index) => {
      const url = this.getUrlKey(chunk)
      const rank = index + 1 // 1-based ranking
      const rrfScore = 1 / (this.k + rank)

      if (resultMap.has(url)) {
        // Update existing result with BM25 rank
        const existing = resultMap.get(url)!
        existing.bm25Rank = rank
        existing.rrfScore += rrfScore
      } else {
        // Create new result
        resultMap.set(url, {
          chunk,
          bm25Rank: rank,
          rrfScore,
        })
      }
    })

    // Process Vector results
    vectorResults.forEach((chunk, index) => {
      const url = this.getUrlKey(chunk)
      const rank = index + 1 // 1-based ranking
      const rrfScore = 1 / (this.k + rank)

      if (resultMap.has(url)) {
        // Update existing result with Vector rank
        const existing = resultMap.get(url)!
        existing.vectorRank = rank
        existing.rrfScore += rrfScore
      } else {
        // Create new result
        resultMap.set(url, {
          chunk,
          vectorRank: rank,
          rrfScore,
        })
      }
    })

    // Convert map to array and sort by RRF score (descending)
    const fusedResults = Array.from(resultMap.values())
      .sort((a, b) => b.rrfScore - a.rrfScore)
      .slice(0, limit)
      .map(result => {
        // Update chunk metadata with fusion information
        const chunk = { ...result.chunk }
        if (!chunk.metadata) {
          chunk.metadata = {}
        }
        chunk.metadata.hybridScore = result.rrfScore
        chunk.metadata.bm25Rank = result.bm25Rank
        chunk.metadata.vectorRank = result.vectorRank
        chunk.confidence = Math.min(result.rrfScore * 10, 1.0) // Normalize to 0-1
        return chunk
      })

    console.log('[HybridSearchFusion] Fused results:', {
      bm25Count: bm25Results.length,
      vectorCount: vectorResults.length,
      fusedCount: fusedResults.length,
      topScore: fusedResults[0]?.metadata?.hybridScore,
    })

    return fusedResults
  }

  /**
   * Get unique key for a chunk (for deduplication)
   * Uses URL if available, otherwise falls back to content hash
   */
  private getUrlKey(chunk: ContextChunk): string {
    if (chunk.url) {
      // Normalize URL (remove trailing slash, convert to lowercase)
      return chunk.url.toLowerCase().replace(/\/$/, '')
    }
    
    // Fallback to content-based key (first 100 chars)
    const content = chunk.content || ''
    return `content:${content.substring(0, 100).toLowerCase()}`
  }

  /**
   * Fuse multiple result sets (for future extension)
   */
  fuseMultiple(
    resultSets: ContextChunk[][],
    limit: number = 20
  ): ContextChunk[] {
    if (resultSets.length === 0) {
      return []
    }

    if (resultSets.length === 1) {
      return resultSets[0].slice(0, limit)
    }

    // Start with first set
    let fused = resultSets[0]

    // Fuse with each subsequent set
    for (let i = 1; i < resultSets.length; i++) {
      fused = this.fuse(fused, resultSets[i], limit * 2) // Get more candidates
    }

    // Return top N
    return fused.slice(0, limit)
  }
}

// Singleton instance
let hybridSearchFusion: HybridSearchFusion | null = null

export function getHybridSearchFusion(k?: number): HybridSearchFusion {
  if (!hybridSearchFusion) {
    const rrfK = k || parseInt(process.env.KRE_RRF_K || '60')
    hybridSearchFusion = new HybridSearchFusion(rrfK)
  }
  return hybridSearchFusion
}
