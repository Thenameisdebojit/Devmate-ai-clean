/**
 * Sub Query Generator
 * Generates and executes sub-queries for multi-hop reasoning
 */

import { SubQuery } from './QueryDecomposer'
import { KREEngine } from '../KREEngine'
import { KREResponse } from '../types'

export class SubQueryGenerator {
  private kreEngine: KREEngine

  constructor() {
    this.kreEngine = new KREEngine()
  }

  /**
   * Execute sub-queries and collect results
   */
  async executeSubQueries(
    subQueries: SubQuery[],
    options: {
      userId: string
      groupIds?: string[]
      projectId?: string
    }
  ): Promise<Map<number, KREResponse>> {
    const results = new Map<number, KREResponse>()

    // Execute queries in dependency order (sequential for dependencies, parallel otherwise)
    const executed = new Set<number>()

    for (const subQuery of subQueries.sort((a, b) => a.priority - b.priority)) {
      // Check if dependencies are satisfied
      if (subQuery.dependsOn && subQuery.dependsOn.some(id => !executed.has(id))) {
        // Wait for dependencies
        await Promise.all(
          subQuery.dependsOn.map(id =>
            new Promise<void>(resolve => {
              const checkInterval = setInterval(() => {
                if (executed.has(id)) {
                  clearInterval(checkInterval)
                  resolve()
                }
              }, 100)
            })
          )
        )
      }

      // Execute sub-query
      const response = await this.kreEngine.search(subQuery.query, options)
      results.set(subQuery.id, response)
      executed.add(subQuery.id)
    }

    return results
  }
}
