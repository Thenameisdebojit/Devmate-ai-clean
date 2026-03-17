/**
 * Batch Embedding Service for KRE General Domain
 * Efficient batch embedding generation with caching
 */

import { BatchEmbeddingService as RAGBatchEmbeddingService } from '@/lib/rag/BatchEmbeddingService'
import { EmbeddingCache } from '../cache/EmbeddingCache'

export interface EmbeddingProgress {
  total: number
  completed: number
  cached: number
  percentage: number
}

export class BatchEmbeddingService {
  private batchEmbeddingService: RAGBatchEmbeddingService
  private embeddingCache: EmbeddingCache
  private batchSize: number = 32
  private progressCallbacks: ((progress: EmbeddingProgress) => void)[] = []

  constructor() {
    this.batchEmbeddingService = new RAGBatchEmbeddingService()
    this.embeddingCache = new EmbeddingCache()
  }

  /**
   * Register progress callback
   */
  onProgress(callback: (progress: EmbeddingProgress) => void): void {
    this.progressCallbacks.push(callback)
  }

  /**
   * Notify progress callbacks
   */
  private notifyProgress(total: number, completed: number, cached: number): void {
    const progress: EmbeddingProgress = {
      total,
      completed,
      cached,
      percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
    }
    this.progressCallbacks.forEach(cb => cb(progress))
  }

  /**
   * Generate embeddings for multiple texts in batch
   */
  async generateEmbeddings(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) {
      return []
    }

    // Check cache first
    const cached: (number[] | null)[] = await Promise.all(
      texts.map(text => this.embeddingCache.get(text))
    )

    const cachedCount = cached.filter(c => c !== null).length
    this.notifyProgress(texts.length, 0, cachedCount)

    // Find texts that need embedding
    const toEmbed: { index: number; text: string }[] = []
    cached.forEach((embedding, index) => {
      if (!embedding) {
        toEmbed.push({ index, text: texts[index] })
      }
    })

    // Generate embeddings for uncached texts
    if (toEmbed.length > 0) {
      console.log('[BatchEmbeddingService] Generating embeddings for', toEmbed.length, 'texts')

      // Process in batches (embedText doesn't support batch, so we parallelize)
      const embeddings: number[][] = []
      for (let i = 0; i < toEmbed.length; i += this.batchSize) {
        const batch = toEmbed.slice(i, i + this.batchSize)
        
        // Generate embeddings in parallel
        const batchEmbeddings = await Promise.all(
          batch.map(item => this.batchEmbeddingService.embedText(item.text))
        )
        
        // Cache embeddings
        for (let j = 0; j < batch.length; j++) {
          await this.embeddingCache.set(batch[j].text, batchEmbeddings[j])
        }

        embeddings.push(...batchEmbeddings)
        
        // Notify progress
        const completed = Math.min(i + this.batchSize, toEmbed.length)
        this.notifyProgress(texts.length, completed, cachedCount)
      }

      // Update cached array with new embeddings
      const embeddingMap = new Map<string, number[]>()
      toEmbed.forEach((item, idx) => {
        embeddingMap.set(item.text, embeddings[idx])
      })

      // Fill in cached array
      cached.forEach((c, i) => {
        if (!c && embeddingMap.has(texts[i])) {
          cached[i] = embeddingMap.get(texts[i])!
        }
      })
    }

    // Return all embeddings (cached + newly generated)
    this.notifyProgress(texts.length, texts.length, cachedCount)
    return cached as number[][]
  }

  /**
   * Generate single embedding (with caching)
   */
  async generateEmbedding(text: string): Promise<number[]> {
    const cached = await this.embeddingCache.get(text)
    if (cached) {
      return cached
    }

    const embedding = await this.batchEmbeddingService.embedText(text)
    await this.embeddingCache.set(text, embedding)
    return embedding
  }

  /**
   * Alias for generateEmbeddings (for compatibility)
   */
  async embedBatch(texts: string[]): Promise<number[][]> {
    return this.generateEmbeddings(texts)
  }

  /**
   * Flush any pending operations (for compatibility)
   */
  async flush(): Promise<void> {
    // No-op for now, but can be used for cleanup
  }
}
