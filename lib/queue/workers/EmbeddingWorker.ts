/**
 * Embedding Worker
 * Processes embedding jobs in background
 */

import { getQueueManager } from '../QueueManager'
import { EmbeddingService } from '@/lib/rag/EmbeddingService'

interface EmbeddingJob {
  assetId: string
  chunks: Array<{
    chunkId: string
    text: string
  }>
  userId: string
}

export class EmbeddingWorker {
  private queueManager = getQueueManager()
  private embeddingService: EmbeddingService

  constructor() {
    this.embeddingService = new EmbeddingService()
    this.registerWorker()
  }

  /**
   * Register worker
   */
  private registerWorker(): void {
    this.queueManager.registerWorker<EmbeddingJob, void>(
      'embeddings',
      async ({ data }) => {
        const { assetId, chunks, userId } = data

        console.log(`[EmbeddingWorker] Processing ${chunks.length} chunks for asset ${assetId}`)

        // Process chunks in batches
        const batchSize = 10
        for (let i = 0; i < chunks.length; i += batchSize) {
          const batch = chunks.slice(i, i + batchSize)

          await Promise.all(
            batch.map(async (chunk) => {
              try {
                const embedding = await this.embeddingService.embedText(chunk.text)
                // Store embedding (this would call VectorStore)
                // Implementation depends on your VectorStore interface
                console.log(`[EmbeddingWorker] Embedded chunk ${chunk.chunkId}`)
              } catch (error: any) {
                console.error(`[EmbeddingWorker] Error embedding chunk ${chunk.chunkId}:`, error)
                throw error
              }
            })
          )
        }

        console.log(`[EmbeddingWorker] Completed embedding for asset ${assetId}`)
      }
    )
  }

  /**
   * Enqueue embedding job
   */
  async enqueue(job: EmbeddingJob): Promise<string> {
    return await this.queueManager.enqueue('embeddings', job, {
      priority: 10, // High priority
    })
  }
}
