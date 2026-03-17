/**
 * Document Indexer for KRE General Domain
 * Indexes documents to Elasticsearch for BM25 search
 */

import { getElasticsearchClient } from './ElasticsearchClient'
import { ContextChunk } from '../types'

export interface IndexableDocument {
  chunkId: string
  title: string
  content: string
  url: string
  domain: string
  authorityScore?: number
  publishedDate?: string
  userId?: string
  groupIds?: string[]
}

export class DocumentIndexer {
  private client = getElasticsearchClient()
  private initialized = false

  /**
   * Initialize indexer (ensure index exists)
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return
    }

    try {
      await this.client.initialize()
      await this.client.ensureIndex()
      this.initialized = true
      console.log('[DocumentIndexer] Initialized')
    } catch (error: any) {
      console.error('[DocumentIndexer] Initialization failed:', error.message)
      throw error
    }
  }

  /**
   * Index a single document
   * Only indexes General domain documents
   */
  async indexDocument(document: IndexableDocument): Promise<void> {
    await this.initialize()

    // Domain isolation: only index General domain
    if (document.domain !== 'general') {
      console.warn('[DocumentIndexer] Skipping non-General domain document:', document.url)
      return
    }

    try {
      await this.client.indexDocument({
        id: document.chunkId,
        title: document.title,
        content: document.content,
        url: document.url,
        domain: 'general', // Enforce domain isolation
        authorityScore: document.authorityScore,
        publishedDate: document.publishedDate,
        chunkId: document.chunkId,
        userId: document.userId,
        groupIds: document.groupIds,
      })
    } catch (error: any) {
      console.error('[DocumentIndexer] Index document failed:', error.message)
      throw error
    }
  }

  /**
   * Bulk index documents
   * Only indexes General domain documents
   */
  async bulkIndex(documents: IndexableDocument[]): Promise<{ succeeded: number; failed: number }> {
    await this.initialize()

    // Filter to only General domain documents
    const generalDocs = documents.filter((doc) => doc.domain === 'general')

    if (generalDocs.length === 0) {
      console.warn('[DocumentIndexer] No General domain documents to index')
      return { succeeded: 0, failed: 0 }
    }

    try {
      const result = await this.client.bulkIndex(
        generalDocs.map((doc) => ({
          id: doc.chunkId,
          title: doc.title,
          content: doc.content,
          url: doc.url,
          domain: 'general', // Enforce domain isolation
          authorityScore: doc.authorityScore,
          publishedDate: doc.publishedDate,
          chunkId: doc.chunkId,
          userId: doc.userId,
          groupIds: doc.groupIds,
        }))
      )

      console.log('[DocumentIndexer] Bulk indexed:', {
        total: generalDocs.length,
        succeeded: result.succeeded,
        failed: result.failed,
      })

      return result
    } catch (error: any) {
      console.error('[DocumentIndexer] Bulk index failed:', error.message)
      throw error
    }
  }

  /**
   * Index ContextChunk (from KRE retrieval)
   */
  async indexChunk(chunk: ContextChunk): Promise<void> {
    // Only index General domain chunks
    if (chunk.domain && chunk.domain !== 'general') {
      return
    }

    await this.indexDocument({
      chunkId: chunk.chunkId || chunk.id || `chunk-${Date.now()}`,
      title: chunk.title || chunk.metadata?.title || 'Untitled',
      content: chunk.content || chunk.text || '',
      url: chunk.url || chunk.metadata?.url || '',
      domain: 'general', // Enforce domain isolation
      authorityScore: chunk.metadata?.authorityScore,
      publishedDate: chunk.metadata?.publishedDate,
      userId: chunk.userId,
      groupIds: chunk.groupIds,
    })
  }

  /**
   * Update document
   */
  async updateDocument(chunkId: string, updates: Partial<IndexableDocument>): Promise<void> {
    await this.initialize()

    try {
      // Get existing document
      const client = await this.client['getClient']()
      const existing = await client.get({
        index: this.client['config'].index,
        id: chunkId,
      })

      // Merge updates
      const updated = {
        ...existing.body._source,
        ...updates,
        domain: 'general', // Enforce domain isolation
      }

      await this.client.indexDocument({
        id: chunkId,
        ...updated,
      } as IndexableDocument)
    } catch (error: any) {
      console.error('[DocumentIndexer] Update document failed:', error.message)
      throw error
    }
  }

  /**
   * Delete document
   */
  async deleteDocument(chunkId: string): Promise<void> {
    await this.initialize()

    try {
      await this.client.deleteDocument(chunkId)
    } catch (error: any) {
      console.error('[DocumentIndexer] Delete document failed:', error.message)
      throw error
    }
  }

  /**
   * Get index statistics
   */
  async getStats(): Promise<{
    documentCount: number
    indexSize: string
  }> {
    await this.initialize()

    try {
      return await this.client.getStats()
    } catch (error: any) {
      console.error('[DocumentIndexer] Get stats failed:', error.message)
      return { documentCount: 0, indexSize: '0' }
    }
  }
}

// Singleton instance
let documentIndexer: DocumentIndexer | null = null

export function getDocumentIndexer(): DocumentIndexer {
  if (!documentIndexer) {
    documentIndexer = new DocumentIndexer()
  }
  return documentIndexer
}
