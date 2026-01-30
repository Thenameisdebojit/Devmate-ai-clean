/**
 * Reranking Service
 * Improves retrieval relevance by re-ranking results
 */

import { RetrievalResult } from './Retriever'
import { getRAGConfig } from './config'

export interface RerankedResult extends RetrievalResult {
  confidence: number
  rerankScore: number
}

export class Reranker {
  private config = getRAGConfig()

  /**
   * Rerank retrieval results by multiple factors
   */
  rerank(
    results: RetrievalResult[],
    query: string,
    options: {
      boostRecent?: boolean
      boostMetadataMatch?: boolean
      boostDomainMatch?: boolean
    } = {}
  ): RerankedResult[] {
    if (results.length === 0) {
      return []
    }

    const reranked = results.map(result => {
      let rerankScore = result.score // Start with original score

      // Boost based on vector similarity (already in score)
      // Additional boosts:

      // 1. Recency boost (if metadata has uploadedAt)
      if (options.boostRecent && result.content.metadata?.uploadedAt) {
        const daysSinceUpload = (Date.now() - new Date(result.content.metadata.uploadedAt).getTime()) / (1000 * 60 * 60 * 24)
        if (daysSinceUpload < 7) {
          rerankScore *= 1.05 // 5% boost for recent content
        }
      }

      // 2. Metadata match boost
      if (options.boostMetadataMatch) {
        // Boost if filename matches query keywords
        const filename = result.content.metadata?.filename || ''
        const queryLower = query.toLowerCase()
        const filenameLower = filename.toLowerCase()
        
        if (filenameLower.includes(queryLower) || queryLower.split(' ').some(word => filenameLower.includes(word))) {
          rerankScore *= 1.1 // 10% boost for filename match
        }
      }

      // 3. Domain match (already filtered, but can boost)
      if (options.boostDomainMatch && result.content.metadata?.domain) {
        rerankScore *= 1.02 // 2% boost for domain match
      }

      // 4. Content length boost (prefer substantial chunks)
      const contentLength = result.content.extracted_text?.length || result.content.caption?.length || 0
      if (contentLength > 100 && contentLength < 2000) {
        rerankScore *= 1.03 // 3% boost for optimal chunk size
      }

      // Calculate confidence (normalized score)
      const confidence = Math.min(1, Math.max(0, rerankScore))

      return {
        ...result,
        rerankScore,
        confidence,
      }
    })

    // Sort by rerank score descending
    reranked.sort((a, b) => b.rerankScore - a.rerankScore)

    // Filter by minimum confidence
    const minConfidence = this.config.minConfidenceScore
    const filtered = reranked.filter(r => r.confidence >= minConfidence)

    // Return top-k
    return filtered.slice(0, this.config.rerankTopK)
  }

  /**
   * Rerank with chunk-level metadata
   */
  rerankChunks(
    results: RetrievalResult[],
    query: string,
    chunkMetadata?: Array<{
      chunkId: string
      pageNumber?: number
      sectionTitle?: string
      tokens: number
    }>
  ): RerankedResult[] {
    const reranked = this.rerank(results, query, {
      boostRecent: true,
      boostMetadataMatch: true,
      boostDomainMatch: true,
    })

    // Additional boost for chunks with page numbers (more specific)
    if (chunkMetadata) {
      const metadataMap = new Map(chunkMetadata.map(m => [m.chunkId, m]))
      
      return reranked.map(result => {
        const metadata = metadataMap.get(result.assetId)
        if (metadata?.pageNumber) {
          // Boost chunks with page numbers (more specific references)
          return {
            ...result,
            rerankScore: result.rerankScore * 1.05,
            confidence: Math.min(1, result.confidence * 1.05),
          }
        }
        return result
      }).sort((a, b) => b.rerankScore - a.rerankScore)
    }

    return reranked
  }
}
