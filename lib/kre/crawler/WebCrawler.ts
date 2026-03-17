/**
 * Web Crawler for KRE General Domain
 * Main crawler implementation that processes URLs
 */

import { BaseCrawler, CrawledPage, CrawlOptions } from './BaseCrawler'
import { ContentExtractor } from './ContentExtractor'
import { CrawlerScheduler, CrawlJob } from './CrawlerScheduler'

export class WebCrawler extends BaseCrawler {
  private contentExtractor: ContentExtractor
  private scheduler: CrawlerScheduler
  private crawledCount = 0
  private maxPages: number
  private domain: string

  constructor(options: CrawlOptions & { domain?: string } = {}) {
    super(options)
    this.contentExtractor = new ContentExtractor()
    this.scheduler = new CrawlerScheduler()
    this.maxPages = options.maxPages || 100
    this.domain = options.domain || 'general'
  }

  /**
   * Extract content from HTML
   */
  protected async extractContent(html: string, url: string): Promise<{
    title: string
    content: string
    metadata: CrawledPage['metadata']
    links: string[]
  }> {
    return await this.contentExtractor.extract(html, url)
  }

  /**
   * Crawl a single URL
   */
  async crawl(url: string): Promise<CrawledPage | null> {
    // Domain isolation: only crawl General domain URLs
    const domain = this.extractDomain(url)
    if (domain && !this.isGeneralDomain(domain)) {
      console.warn('[WebCrawler] Skipping non-General domain URL:', url)
      return null
    }

    // Check robots.txt
    if (!(await this.canCrawl(url))) {
      console.warn('[WebCrawler] robots.txt disallows crawling:', url)
      return null
    }

    // Rate limiting
    await this.rateLimit(domain)

    try {
      // Fetch URL
      const response = await this.fetchUrl(url)

      if (!response.ok) {
        console.warn('[WebCrawler] Failed to fetch:', url, response.status)
        return null
      }

      const html = await response.text()

      // Extract content
      const extracted = await this.extractContent(html, url)

      // Validate content
      if (!this.contentExtractor.validateContent(extracted.content)) {
        console.warn('[WebCrawler] Content too short, skipping:', url)
        return null
      }

      const crawledPage: CrawledPage = {
        url,
        title: extracted.title,
        content: extracted.content,
        html, // Store raw HTML for future processing
        metadata: extracted.metadata,
        links: extracted.links.filter(link => this.isValidUrl(link)),
        statusCode: response.status,
      }

      this.crawledCount++

      return crawledPage
    } catch (error: any) {
      console.error('[WebCrawler] Crawl failed:', url, error.message)
      return null
    }
  }

  /**
   * Crawl multiple URLs
   */
  async crawlBatch(urls: string[]): Promise<CrawledPage[]> {
    const results: CrawledPage[] = []

    for (const url of urls) {
      if (this.crawledCount >= this.maxPages) {
        console.log('[WebCrawler] Reached max pages limit:', this.maxPages)
        break
      }

      const page = await this.crawl(url)
      if (page) {
        results.push(page)

        // Add discovered links to queue (for future crawling)
        for (const link of page.links) {
          await this.scheduler.enqueue(link, {
            domain: 'general', // Enforce domain isolation
            priority: 0.5, // Lower priority for discovered links
          })
        }
      }

      // Small delay between pages
      await new Promise(resolve => setTimeout(resolve, 100))
    }

    return results
  }

  /**
   * Start crawling from seed URLs
   */
  async startCrawl(seedUrls: string[], crawlId?: string): Promise<{
    crawled: number
    failed: number
    queued: number
  }> {
    // Add seed URLs to queue
    for (const url of seedUrls) {
      await this.scheduler.enqueue(url, {
        domain: 'general', // Enforce domain isolation
        priority: 1.0, // High priority for seed URLs
        immediate: true,
      })
    }

    let crawled = 0
    let failed = 0

    // Process queue
    while (this.crawledCount < this.maxPages) {
      const job = await this.scheduler.dequeue()
      if (!job) {
        break // Queue empty
      }

      const page = await this.crawl(job.url)
      if (page) {
        crawled++
        
        // Store page if crawlId provided
        if (crawlId) {
          const { CrawlIndexer } = await import('./CrawlIndexer')
          const indexer = new CrawlIndexer()
          
          // Get existing pages and add new one
          const { getRedisCache } = await import('@/lib/cache/RedisCache')
          const redisCache = getRedisCache()
          const pagesKey = `kre-general:crawler:pages:${crawlId}`
          const existingPagesData = await redisCache.get<string>('source-lookup' as any, pagesKey)
          const existingPages: CrawledPage[] = existingPagesData ? JSON.parse(existingPagesData) : []
          existingPages.push(page)
          
          // Update stored pages
          await indexer.storeCrawledPages(crawlId, existingPages)
        }
      } else {
        failed++

        // Retry logic
        if (job.retryCount < 3) {
          job.retryCount++
          job.scheduledAt = Date.now() + (job.retryCount * 60000) // Exponential backoff
          await this.scheduler.enqueue(job.url, {
            domain: 'general',
            priority: job.priority * 0.5, // Lower priority on retry
          })
        }
      }
    }

    return {
      crawled,
      failed,
      queued: this.scheduler.getQueueSize(),
    }
  }

  /**
   * Check if domain is General domain (for isolation)
   */
  private isGeneralDomain(domain: string): boolean {
    // For now, all domains are allowed for General domain crawler
    // In future, could filter to specific domains
    return true
  }

  /**
   * Get crawl statistics
   */
  getStats(): {
    crawled: number
    maxPages: number
    queueSize: number
  } {
    return {
      crawled: this.crawledCount,
      maxPages: this.maxPages,
      queueSize: this.scheduler.getQueueSize(),
    }
  }
}
