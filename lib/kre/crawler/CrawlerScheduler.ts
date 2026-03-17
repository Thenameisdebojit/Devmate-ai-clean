/**
 * Crawler Scheduler for KRE General Domain
 * Manages crawl queue, priorities, and frequency
 */

import { getRedisCache } from '@/lib/cache/RedisCache'

export interface CrawlJob {
  url: string
  priority: number
  domain: string
  scheduledAt: number
  retryCount: number
}

export class CrawlerScheduler {
  private redisCache = getRedisCache()
  private priorityQueue: CrawlJob[] = []
  private seenUrls = new Set<string>()

  /**
   * Add URL to crawl queue with priority
   */
  async enqueue(url: string, options: {
    priority?: number
    domain?: string
    immediate?: boolean
  } = {}): Promise<void> {
    // Domain isolation: only queue General domain URLs
    const domain = options.domain || this.extractDomain(url)
    if (domain && !this.isGeneralDomain(domain)) {
      console.warn('[CrawlerScheduler] Skipping non-General domain URL:', url)
      return
    }

    // Check if already seen
    const urlKey = this.normalizeUrl(url)
    if (this.seenUrls.has(urlKey)) {
      return
    }

    // Calculate priority
    const priority = options.priority || this.calculatePriority(url, domain)

    const job: CrawlJob = {
      url,
      priority,
      domain: 'general', // Enforce domain isolation
      scheduledAt: options.immediate ? Date.now() : this.predictNextCrawl(url, domain),
      retryCount: 0,
    }

    this.priorityQueue.push(job)
    this.seenUrls.add(urlKey)

    // Sort by priority (higher first)
    this.priorityQueue.sort((a, b) => b.priority - a.priority)

    // Store in Redis for persistence (with kre-general- prefix for isolation)
    try {
      await this.redisCache.set('source-lookup' as any, `kre-general:crawler:queue:${urlKey}`, JSON.stringify(job))
    } catch (error) {
      // Redis unavailable, continue with in-memory queue
      console.warn('[CrawlerScheduler] Failed to persist job to Redis:', error)
    }
  }

  /**
   * Get next URL to crawl
   */
  async dequeue(): Promise<CrawlJob | null> {
    if (this.priorityQueue.length === 0) {
      return null
    }

    // Get highest priority job that's ready to crawl
    const now = Date.now()
    for (let i = 0; i < this.priorityQueue.length; i++) {
      const job = this.priorityQueue[i]
      if (job.scheduledAt <= now) {
        this.priorityQueue.splice(i, 1)
        return job
      }
    }

    // No jobs ready, return highest priority (will wait)
    return this.priorityQueue.shift() || null
  }

  /**
   * Calculate priority for URL
   * Higher priority = higher authority + freshness + backlinks
   */
  private calculatePriority(url: string, domain: string): number {
    let priority = 0.5 // Base priority

    // Domain authority (simplified - in production, use PageRank or similar)
    const authority = this.getDomainAuthority(domain)
    priority += 0.3 * authority

    // Freshness score (news sites get higher priority)
    const freshness = this.estimateFreshness(domain)
    priority += 0.2 * freshness

    // URL patterns (prioritize articles, posts over homepages)
    if (url.match(/\/article\/|\/post\/|\/blog\/|\/news\//)) {
      priority += 0.2
    }

    // HTTPS gets slight boost
    if (url.startsWith('https://')) {
      priority += 0.1
    }

    return Math.min(priority, 1.0)
  }

  /**
   * Get domain authority (simplified)
   * In production, use actual PageRank or similar metric
   */
  private getDomainAuthority(domain: string): number {
    // High-authority domains
    const highAuthority = [
      'wikipedia.org',
      'github.com',
      'stackoverflow.com',
      'reddit.com',
      'news.ycombinator.com',
      'arxiv.org',
      'ieee.org',
      'acm.org',
    ]

    if (highAuthority.some(auth => domain.includes(auth))) {
      return 1.0
    }

    // Medium authority (common TLDs, known domains)
    const mediumAuthority = ['.edu', '.gov', '.org']
    if (mediumAuthority.some(tld => domain.endsWith(tld))) {
      return 0.7
    }

    // Default
    return 0.5
  }

  /**
   * Estimate content freshness (how often content updates)
   */
  private estimateFreshness(domain: string): number {
    // News sites update frequently
    if (domain.includes('news.') || domain.includes('cnn.com') || domain.includes('bbc.com')) {
      return 1.0
    }

    // Blogs update weekly/monthly
    if (domain.includes('blog.') || domain.includes('medium.com')) {
      return 0.6
    }

    // Documentation/static sites update rarely
    if (domain.includes('docs.') || domain.includes('wiki.')) {
      return 0.3
    }

    // Default
    return 0.5
  }

  /**
   * Predict when URL should be re-crawled
   */
  private predictNextCrawl(url: string, domain: string): number {
    const freshness = this.estimateFreshness(domain)
    
    // News: daily
    if (freshness >= 0.9) {
      return Date.now() + 24 * 60 * 60 * 1000
    }
    
    // Blogs: weekly
    if (freshness >= 0.6) {
      return Date.now() + 7 * 24 * 60 * 60 * 1000
    }
    
    // Static: monthly
    return Date.now() + 30 * 24 * 60 * 60 * 1000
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
   * Normalize URL for deduplication
   */
  private normalizeUrl(url: string): string {
    try {
      const parsed = new URL(url)
      // Remove trailing slash, convert to lowercase
      return `${parsed.protocol}//${parsed.hostname}${parsed.pathname.replace(/\/$/, '')}${parsed.search}`.toLowerCase()
    } catch {
      return url.toLowerCase()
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
   * Get queue size
   */
  getQueueSize(): number {
    return this.priorityQueue.length
  }

  /**
   * Clear queue
   */
  clearQueue(): void {
    this.priorityQueue = []
    this.seenUrls.clear()
  }
}
