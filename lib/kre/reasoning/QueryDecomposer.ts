/**
 * Query Decomposer
 * Breaks complex queries into sub-queries for multi-hop reasoning
 */

import { NormalizedQuery } from '../types'

export interface SubQuery {
  id: number
  query: string
  dependsOn?: number[] // IDs of queries this depends on
  priority: number
}

export class QueryDecomposer {
  /**
   * Detect if query requires multi-hop reasoning
   */
  isMultiHop(query: string, normalizedQuery: NormalizedQuery): boolean {
    // Heuristic: queries with multiple entities, comparisons, or "then" / "after" indicate multi-hop
    const multiHopIndicators = [
      /\bthen\b/i,
      /\bafter\b/i,
      /\bbefore\b/i,
      /\bcompare\b/i,
      /\bdifference between\b/i,
      /\brelationship between\b/i,
      /\bhow.*affect\b/i,
      /\bwhat.*cause\b/i,
      /\bwhy.*happen\b/i,
    ]

    return multiHopIndicators.some(pattern => pattern.test(query))
  }

  /**
   * Decompose query into sub-queries
   */
  async decompose(
    query: string,
    normalizedQuery: NormalizedQuery
  ): Promise<SubQuery[]> {
    // Simple decomposition (can be enhanced with LLM)
    if (!this.isMultiHop(query, normalizedQuery)) {
      return [
        {
          id: 1,
          query,
          priority: 1,
        },
      ]
    }

    // For now, return single query (LLM-based decomposition can be added)
    // In production, this would use an LLM to break down the query
    return [
      {
        id: 1,
        query,
        priority: 1,
      },
    ]
  }
}
