/**
 * Base Crawler for KRE General Domain
 * Abstract crawler with common functionality (URL queue, robots.txt, rate limiting)
 */

import { getRedisCache, CacheLayer } from '@/lib/cache/RedisCache'

export interface CrawlOptions {
  maxPages?: number
  delay?: number // Delay between requests (ms)
  timeout?: number // Request timeout (ms)
  userAgent?: string
  respectRobots?: boolean
}

export interface CrawledPage {
  url: string
  title: string
  content: string
  html: string
  metadata: {
    author?: string
    publishedDate?: string
    language?: string
    wordCount?: number
  }
  links: string[]
  statusCode: number
}

export abstract class BaseCrawler {
  protected options: Required<CrawlOptions>
  protected redisCache = getRedisCache()
  protected robotsCache = new Map<string, { rules: any; expires: number }>()

  constructor(options: CrawlOptions = {}) {
    this.options = {
      maxPages: options.maxPages || 100,
      delay: options.delay || 2000, // 2 seconds default
      timeout: options.timeout || 10000, // 10 seconds
      userAgent: options.userAgent || 'DevmateKREBot/1.0 (+https://devmate.ai/bot)',
      respectRobots: options.respectRobots !== false, // Default true
    }
  }

  /**
   * Check if URL is valid
   */
  protected isValidUrl(url: string): boolean {
    try {
      const parsed = new URL(url)
      return parsed.protocol === 'http:' || parsed.protocol === 'https:'
    } catch {
      return false
    }
  }

  /**
   * Extract domain from URL
   */
  protected extractDomain(url: string): string {
    try {
      return new URL(url).hostname
    } catch {
      return ''
    }
  }

  /**
   * Check if URL should be crawled based on robots.txt
   */
  protected async canCrawl(url: string): Promise<boolean> {
    if (!this.options.respectRobots) {
      return true
    }

    try {
      const domain = this.extractDomain(url)
      const robotsUrl = `https://${domain}/robots.txt`

      // Check cache
      const cached = this.robotsCache.get(domain)
      if (cached && cached.expires > Date.now()) {
        return this.checkRobotsRules(cached.rules, url)
      }

      // Fetch robots.txt
      const response = await fetch(robotsUrl, {
        signal: AbortSignal.timeout(5000),
        headers: {
          'User-Agent': this.options.userAgent,
        },
      })

      if (!response.ok) {
        // If robots.txt doesn't exist or is inaccessible, allow crawling
        return true
      }

      const robotsText = await response.text()
      const rules = this.parseRobotsTxt(robotsText)

      // Cache for 1 hour
      this.robotsCache.set(domain, {
        rules,
        expires: Date.now() + 3600000,
      })

      return this.checkRobotsRules(rules, url)
    } catch (error) {
      // On error, allow crawling (fail open)
      console.warn('[BaseCrawler] robots.txt check failed, allowing crawl:', error)
      return true
    }
  }

  /**
   * Parse robots.txt content
   */
  private parseRobotsTxt(content: string): any {
    const rules: any = {
      userAgents: {},
      crawlDelay: 0,
    }

    let currentUserAgent = '*'
    const lines = content.split('\n')

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) {
        continue
      }

      const [key, ...valueParts] = trimmed.split(':')
      const value = valueParts.join(':').trim().toLowerCase()

      if (key.toLowerCase() === 'user-agent') {
        currentUserAgent = value
        if (!rules.userAgents[currentUserAgent]) {
          rules.userAgents[currentUserAgent] = { allow: [], disallow: [] }
        }
      } else if (key.toLowerCase() === 'disallow') {
        if (rules.userAgents[currentUserAgent]) {
          rules.userAgents[currentUserAgent].disallow.push(value)
        }
      } else if (key.toLowerCase() === 'allow') {
        if (rules.userAgents[currentUserAgent]) {
          rules.userAgents[currentUserAgent].allow.push(value)
        }
      } else if (key.toLowerCase() === 'crawl-delay') {
        rules.crawlDelay = parseInt(value) || 0
      }
    }

    return rules
  }

  /**
   * Check if URL matches robots.txt rules
   */
  private checkRobotsRules(rules: any, url: string): boolean {
    // Check for our user agent or wildcard
    const userAgentRules = rules.userAgents['*'] || rules.userAgents['devmatekrebot/1.0'] || { allow: [], disallow: [] }

    // Check disallow rules first
    for (const disallow of userAgentRules.disallow) {
      if (disallow === '/') {
        return false // Disallow all
      }
      if (url.includes(disallow)) {
        return false
      }
    }

    // Check allow rules
    for (const allow of userAgentRules.allow) {
      if (url.includes(allow)) {
        return true
      }
    }

    // Default: allow if no specific rules
    return userAgentRules.disallow.length === 0 || userAgentRules.disallow[0] !== '/'
  }

  /**
   * Rate limiting: delay between requests to same domain
   */
  protected async rateLimit(domain: string): Promise<void> {
    const delay = this.options.delay
    // Use kre-general- prefix for domain isolation
    const lastRequestKey = `kre-general:crawler:last-request:${domain}`
    
    try {
      // Check last request time from Redis
      const lastRequestStr = await this.redisCache.get('source-lookup' as CacheLayer, lastRequestKey) as string | null
      const lastRequest = lastRequestStr ? parseInt(lastRequestStr) : null
      
      if (lastRequest) {
        const timeSinceLastRequest = Date.now() - lastRequest
        if (timeSinceLastRequest < delay) {
          const waitTime = delay - timeSinceLastRequest
          console.log(`[BaseCrawler] Rate limiting: waiting ${waitTime}ms for domain ${domain}`)
          await new Promise(resolve => setTimeout(resolve, waitTime))
        }
      }

      // Update last request time (store as string for Redis compatibility)
      await this.redisCache.set('source-lookup' as CacheLayer, lastRequestKey, String(Date.now()))
    } catch (error) {
      // If Redis fails, use simple delay
      console.warn(`[BaseCrawler] Redis rate limit check failed, using simple delay for ${domain}`)
      await new Promise(resolve => setTimeout(resolve, delay))
    }
  }

  /**
   * Fetch URL with timeout and error handling
   */
  protected async fetchUrl(url: string): Promise<Response> {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), this.options.timeout)

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': this.options.userAgent,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      })

      clearTimeout(timeoutId)
      return response
    } catch (error: any) {
      clearTimeout(timeoutId)
      if (error.name === 'AbortError') {
        throw new Error(`Request timeout for ${url}`)
      }
      throw error
    }
  }

  /**
   * Abstract method: Extract content from HTML
   * Must be implemented by subclasses
   */
  protected abstract extractContent(html: string, url: string): Promise<{
    title: string
    content: string
    metadata: CrawledPage['metadata']
    links: string[]
  }>

  /**
   * Abstract method: Crawl a single URL
   * Must be implemented by subclasses
   */
  abstract crawl(url: string): Promise<CrawledPage | null>

  /**
   * Abstract method: Crawl multiple URLs
   * Must be implemented by subclasses
   */
  abstract crawlBatch(urls: string[]): Promise<CrawledPage[]>
}
