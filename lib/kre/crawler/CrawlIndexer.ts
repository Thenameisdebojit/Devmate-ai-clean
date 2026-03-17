/**
 * Crawl Indexer for KRE General Domain
 * Indexes crawled documents to Elasticsearch + Weaviate
 */

import { CrawledPage } from './BaseCrawler'
import { getDocumentIndexer } from '../search/DocumentIndexer'
import { SemanticChunker } from '../processing/SemanticChunker'
import { BatchEmbeddingService } from '../processing/BatchEmbeddingService'
import { getVectorStore } from '@/lib/rag/VectorStore'

export class CrawlIndexer {
  private documentIndexer = getDocumentIndexer()
  private chunker: SemanticChunker
  private embeddingService: BatchEmbeddingService
  private vectorStore = getVectorStore()

  constructor() {
    this.chunker = new SemanticChunker()
    this.embeddingService = new BatchEmbeddingService()
  }

  /**
   * Index crawled pages for a crawl job
   * Retrieves stored pages from Redis and indexes them
   */
  async indexCrawledPages(crawlId: string): Promise<number> {
    console.log('[CrawlIndexer] Indexing crawled pages for crawl:', crawlId)
    
    try {
      const { getRedisCache } = await import('@/lib/cache/RedisCache')
      const redisCache = getRedisCache()
      
      // Retrieve stored pages from Redis (with kre-general- prefix for isolation)
      const pagesKey = `kre-general:crawler:pages:${crawlId}`
      const pagesData = await redisCache.get<string>('source-lookup' as any, pagesKey)
      
      if (!pagesData) {
        console.warn('[CrawlIndexer] No pages found for crawl:', crawlId)
        return 0
      }

      const pages: CrawledPage[] = JSON.parse(pagesData)
      let indexedCount = 0

      // Index each page
      for (const page of pages) {
        try {
          // Extract userId and groupIds from page metadata if available
          const userId = (page.metadata as any)?.userId || 'system'
          const groupIds = (page.metadata as any)?.groupIds || []

          await this.indexPage(page, userId, groupIds)
          indexedCount++
        } catch (error: any) {
          console.error('[CrawlIndexer] Failed to index page:', page.url, error.message)
        }
      }

      console.log(`[CrawlIndexer] Indexed ${indexedCount}/${pages.length} pages for crawl ${crawlId}`)
      return indexedCount
    } catch (error: any) {
      console.error('[CrawlIndexer] Error indexing crawled pages:', error.message)
      throw error
    }
  }

  /**
   * Store crawled pages for a crawl job (called by crawler)
   */
  async storeCrawledPages(crawlId: string, pages: CrawledPage[]): Promise<void> {
    try {
      const { getRedisCache } = await import('@/lib/cache/RedisCache')
      const redisCache = getRedisCache()
      
      // Store pages in Redis with kre-general- prefix for isolation (7-day TTL)
      const pagesKey = `kre-general:crawler:pages:${crawlId}`
      await redisCache.set('source-lookup' as any, pagesKey, JSON.stringify(pages), 7 * 24 * 60 * 60)
      
      console.log(`[CrawlIndexer] Stored ${pages.length} pages for crawl ${crawlId}`)
    } catch (error: any) {
      console.error('[CrawlIndexer] Error storing crawled pages:', error.message)
      // Don't throw - allow crawler to continue even if storage fails
    }
  }

  /**
   * Index a single crawled page
   */
  async indexPage(page: CrawledPage, userId?: string, groupIds?: string[]): Promise<void> {
    // Domain isolation: only index General domain pages
    const domain = this.extractDomain(page.url)
    if (domain && !this.isGeneralDomain(domain)) {
      console.warn('[CrawlIndexer] Skipping non-General domain page:', page.url)
      return
    }

    try {
      // Chunk document
      const chunks = await this.chunker.chunk(page.content, {
        title: page.title,
        url: page.url,
        domain: 'general', // Enforce domain isolation
        publishedDate: page.metadata.publishedDate,
        authorityScore: this.calculateAuthorityScore(page.url, domain),
      })

      // Generate embeddings using batch service
      const embeddings = await this.embeddingService.generateEmbeddings(
        chunks.map(chunk => chunk.content)
      )

      // Index to Elasticsearch (BM25)
      await this.documentIndexer.bulkIndex(
        chunks.map((chunk, index) => ({
          chunkId: chunk.chunkId || `chunk-${Date.now()}-${index}`,
          title: page.title,
          content: chunk.content,
          url: page.url,
          domain: 'general', // Enforce domain isolation
          authorityScore: chunk.metadata?.authorityScore,
          publishedDate: page.metadata.publishedDate,
          userId,
          groupIds,
        }))
      )

      // Index to Weaviate (Vector search)
      // TODO: Implement Weaviate indexing in Sprint 3

      // Index to MongoDB vector store (existing system)
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i]
        const embedding = embeddings[i]

        await this.vectorStore.storeEmbedding({
          assetId: `crawl-${page.url}-${i}`,
          embedding,
          modality: 'text',
          source: 'crawl',
          userId: userId || 'system',
          groupIds: groupIds || [],
          domain: 'general', // Enforce domain isolation
          content: {
            extracted_text: chunk.content,
            caption: page.title,
            metadata: {
              chunkId: chunk.chunkId || `chunk-${Date.now()}-${i}`,
              url: page.url,
              publishedDate: page.metadata.publishedDate,
              authorityScore: chunk.metadata?.authorityScore,
              source: 'crawl',
            },
          },
        })
      }

      console.log('[CrawlIndexer] Indexed page:', {
        url: page.url,
        chunks: chunks.length,
        domain: 'general',
      })
    } catch (error: any) {
      console.error('[CrawlIndexer] Index page failed:', page.url, error.message)
      throw error
    }
  }

  /**
   * Calculate authority score for URL
   */
  private calculateAuthorityScore(url: string, domain: string): number {
    // Simplified authority scoring
    // In production, use actual PageRank or similar

    // High-authority domains
    const highAuthority = [
      'wikipedia.org',
      'github.com',
      'stackoverflow.com',
      'reddit.com',
      'news.ycombinator.com',
      'arxiv.org',
    ]

    if (highAuthority.some(auth => domain.includes(auth))) {
      return 1.0
    }

    // Medium authority
    const mediumAuthority = ['.edu', '.gov', '.org']
    if (mediumAuthority.some(tld => domain.endsWith(tld))) {
      return 0.7
    }

    // Default
    return 0.5
  }

  /**
   * Extract domain from URL
   */
  private extractDomain(url: string): string {
    try {
      return new URL(url).hostname
    } catch {
      return ''
    }
  }

  /**
   * Check if domain is General domain (for isolation)
   */
  private isGeneralDomain(domain: string): boolean {
    // For now, all domains are allowed for General domain crawler
    return true
  }
}
