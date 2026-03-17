/**
 * Hop Tracker
 * Tracks reasoning hops for explainability
 */

import { HopInfo } from './ContextFuser'

export interface ReasoningChain {
  originalQuery: string
  hops: HopInfo[]
  finalAnswer: string
  timestamp: number
}

export class HopTracker {
  private chains: Map<string, ReasoningChain> = new Map()

  /**
   * Track a reasoning chain
   */
  track(
    queryId: string,
    originalQuery: string,
    hops: HopInfo[],
    finalAnswer: string
  ): void {
    this.chains.set(queryId, {
      originalQuery,
      hops,
      finalAnswer,
      timestamp: Date.now(),
    })
  }

  /**
   * Get reasoning chain for a query
   */
  getChain(queryId: string): ReasoningChain | null {
    return this.chains.get(queryId) || null
  }

  /**
   * Clear old chains (older than 1 hour)
   */
  clearOldChains(): void {
    const oneHourAgo = Date.now() - 3600000
    for (const [id, chain] of this.chains.entries()) {
      if (chain.timestamp < oneHourAgo) {
        this.chains.delete(id)
      }
    }
  }
}
