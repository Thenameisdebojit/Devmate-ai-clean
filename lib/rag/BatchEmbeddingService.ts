/**
 * Batch Embedding Service
 * Wraps EmbeddingService with batching for cost optimization
 */

import { EmbeddingBatcher } from './EmbeddingBatcher'
import { EmbeddingService } from './EmbeddingService'

export class BatchEmbeddingService {
  private embeddingService: EmbeddingService
  private batcher: EmbeddingBatcher
  private costTracking: {
    totalBatches: number
    totalTexts: number
    totalCost: number
  }

  constructor() {
    this.embeddingService = new EmbeddingService()
    this.batcher = new EmbeddingBatcher({
      batchSize: 100,
      timeWindow: 100,
      maxWait: 500,
    })
    this.costTracking = {
      totalBatches: 0,
      totalTexts: 0,
      totalCost: 0,
    }
  }

  /**
   * Embed text (with automatic batching)
   */
  async embedText(text: string): Promise<number[]> {
    this.costTracking.totalTexts++
    return await this.batcher.add(text)
  }

  /**
   * Embed multiple texts (explicit batching)
   */
  async embedBatch(texts: string[]): Promise<number[][]> {
    this.costTracking.totalTexts += texts.length

    // Process in batches
    const batchSize = 100
    const results: number[][] = []

    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize)
      const batchResults = await Promise.all(
        batch.map((text) => this.batcher.add(text))
      )
      results.push(...batchResults)
      this.costTracking.totalBatches++
    }

    return results
  }

  /**
   * Get cost statistics
   */
  getCostStats(): {
    totalBatches: number
    totalTexts: number
    avgBatchSize: number
    estimatedCost: number
  } {
    const avgBatchSize =
      this.costTracking.totalBatches > 0
        ? this.costTracking.totalTexts / this.costTracking.totalBatches
        : 0

    // Estimate cost (example: $0.0001 per 1K tokens, ~1 token per character)
    const estimatedCost = (this.costTracking.totalTexts * 100) / 1000 * 0.0001

    return {
      totalBatches: this.costTracking.totalBatches,
      totalTexts: this.costTracking.totalTexts,
      avgBatchSize,
      estimatedCost,
    }
  }

  /**
   * Force flush pending batches
   */
  async flush(): Promise<void> {
    await this.batcher.forceFlush()
  }
}
