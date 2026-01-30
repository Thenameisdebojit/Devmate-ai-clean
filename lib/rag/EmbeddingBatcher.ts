/**
 * Embedding Batcher
 * Batches multiple texts for efficient embedding
 */

interface BatchItem {
  text: string
  resolve: (embedding: number[]) => void
  reject: (error: Error) => void
}

export class EmbeddingBatcher {
  private batch: BatchItem[] = []
  private batchSize: number
  private timeWindow: number // milliseconds
  private maxWait: number // milliseconds
  private flushTimer: NodeJS.Timeout | null = null
  private processing = false

  constructor(config?: { batchSize?: number; timeWindow?: number; maxWait?: number }) {
    this.batchSize = config?.batchSize || 100
    this.timeWindow = config?.timeWindow || 100
    this.maxWait = config?.maxWait || 500
  }

  /**
   * Add text to batch
   */
  async add(text: string): Promise<number[]> {
    return new Promise((resolve, reject) => {
      this.batch.push({
        text,
        resolve,
        reject,
      })

      // Check if batch is full
      if (this.batch.length >= this.batchSize) {
        this.flush()
        return
      }

      // Start timer if first item
      if (this.batch.length === 1) {
        this.startTimer()
      }
    })
  }

  /**
   * Start flush timer
   */
  private startTimer(): void {
    if (this.flushTimer) {
      return
    }

    this.flushTimer = setTimeout(() => {
      this.flush()
    }, this.timeWindow)
  }

  /**
   * Flush batch
   */
  private async flush(): Promise<void> {
    if (this.processing || this.batch.length === 0) {
      return
    }

    // Clear timer
    if (this.flushTimer) {
      clearTimeout(this.flushTimer)
      this.flushTimer = null
    }

    // Get current batch
    const currentBatch = this.batch.splice(0, this.batchSize)
    this.processing = true

    try {
      // Process batch
      await this.processBatch(currentBatch)
    } catch (error: any) {
      // Reject all items in batch
      currentBatch.forEach((item) => {
        item.reject(error)
      })
    } finally {
      this.processing = false

      // If more items, start new timer
      if (this.batch.length > 0) {
        this.startTimer()
      }
    }
  }

  /**
   * Process batch
   */
  private async processBatch(batch: BatchItem[]): Promise<void> {
    const texts = batch.map((item) => item.text)

    // Import embedding service
    const { EmbeddingService } = await import('./EmbeddingService')
    const embeddingService = new EmbeddingService()

    // Batch embed (if service supports it)
    // For now, process sequentially (service would need batch support)
    const embeddings = await Promise.all(
      texts.map((text) => embeddingService.embedText(text))
    )

    // Resolve all promises
    batch.forEach((item, index) => {
      item.resolve(embeddings[index])
    })
  }

  /**
   * Force flush (for shutdown)
   */
  async forceFlush(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer)
      this.flushTimer = null
    }

    while (this.batch.length > 0) {
      await this.flush()
    }
  }
}
