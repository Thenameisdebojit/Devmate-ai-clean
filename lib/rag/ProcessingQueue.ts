/**
 * Simple In-Memory Processing Queue
 * Processes RAG assets asynchronously
 */

interface QueueJob {
  assetId: string
  userId: string
  retries: number
  createdAt: Date
}

export class ProcessingQueue {
  private queue: QueueJob[] = []
  private processing: Set<string> = new Set()
  private maxRetries = 3
  private processingInterval: NodeJS.Timeout | null = null

  constructor() {
    // Start processing loop
    this.startProcessing()
  }

  /**
   * Add asset to processing queue
   */
  enqueue(assetId: string, userId: string): void {
    // Check if already in queue or processing
    if (this.queue.some(job => job.assetId === assetId) || this.processing.has(assetId)) {
      console.log(`[ProcessingQueue] Asset ${assetId} already in queue or processing`)
      return
    }

    this.queue.push({
      assetId,
      userId,
      retries: 0,
      createdAt: new Date(),
    })

    console.log(`[ProcessingQueue] Enqueued asset ${assetId} (queue size: ${this.queue.length})`)
  }

  /**
   * Start processing loop
   */
  private startProcessing(): void {
    // Process one job every 2 seconds
    this.processingInterval = setInterval(() => {
      this.processNext()
    }, 2000)
  }

  /**
   * Process next job in queue
   */
  private async processNext(): Promise<void> {
    if (this.queue.length === 0 || this.processing.size >= 3) {
      return // Max 3 concurrent processing
    }

    const job = this.queue.shift()
    if (!job) return

    this.processing.add(job.assetId)

    try {
      console.log(`[ProcessingQueue] Processing asset ${job.assetId}`)
      
      // Import and call process route logic
      const { IngestionPipeline } = await import('./IngestionPipeline')
      const pipeline = new IngestionPipeline()
      
      const result = await pipeline.ingestAsset(job.assetId)
      
      if (result.success) {
        console.log(`[ProcessingQueue] Successfully processed asset ${job.assetId}`)
      } else {
        console.error(`[ProcessingQueue] Failed to process asset ${job.assetId}:`, result.error)
        
        // Retry if retries left
        if (job.retries < this.maxRetries) {
          job.retries++
          this.queue.push(job)
          console.log(`[ProcessingQueue] Retrying asset ${job.assetId} (attempt ${job.retries + 1}/${this.maxRetries + 1})`)
        } else {
          // Update KnowledgeAsset status to failed
          const { connectDB } = await import('@/lib/mongodb')
          await connectDB()
          const KnowledgeAsset = (await import('@/models/KnowledgeAsset')).default
          await KnowledgeAsset.findOneAndUpdate(
            { assetId: job.assetId },
            {
              $set: {
                status: 'failed',
                error: result.error || 'Processing failed after retries',
              },
            }
          )
        }
      }
    } catch (error: any) {
      console.error(`[ProcessingQueue] Error processing asset ${job.assetId}:`, error)
      
      // Retry if retries left
      if (job.retries < this.maxRetries) {
        job.retries++
        this.queue.push(job)
        console.log(`[ProcessingQueue] Retrying asset ${job.assetId} after error (attempt ${job.retries + 1}/${this.maxRetries + 1})`)
      } else {
        // Update KnowledgeAsset status to failed
        try {
          const { connectDB } = await import('@/lib/mongodb')
          await connectDB()
          const KnowledgeAsset = (await import('@/models/KnowledgeAsset')).default
          await KnowledgeAsset.findOneAndUpdate(
            { assetId: job.assetId },
            {
              $set: {
                status: 'failed',
                error: error.message || 'Processing failed after retries',
              },
            }
          )
        } catch (updateError) {
          console.error(`[ProcessingQueue] Failed to update status for ${job.assetId}:`, updateError)
        }
      }
    } finally {
      this.processing.delete(job.assetId)
    }
  }

  /**
   * Get queue status
   */
  getStatus(): { queueSize: number; processing: number; processingIds: string[] } {
    return {
      queueSize: this.queue.length,
      processing: this.processing.size,
      processingIds: Array.from(this.processing),
    }
  }

  /**
   * Stop processing
   */
  stop(): void {
    if (this.processingInterval) {
      clearInterval(this.processingInterval)
      this.processingInterval = null
    }
  }
}

// Singleton instance
let queueInstance: ProcessingQueue | null = null

export function getProcessingQueue(): ProcessingQueue {
  if (!queueInstance) {
    queueInstance = new ProcessingQueue()
  }
  return queueInstance
}
