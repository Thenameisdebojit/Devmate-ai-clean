/**
 * KRE Crawler API Endpoint
 * Admin-only endpoint to trigger and manage web crawls for General domain
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { WebCrawler } from '@/lib/kre/crawler/WebCrawler'
import { getDocumentIndexer } from '@/lib/kre/search/DocumentIndexer'
import { CrawlIndexer } from '@/lib/kre/crawler/CrawlIndexer'
import { withKreRateLimit } from '@/lib/kre/rateLimit/withKreRateLimit'

async function handlePost(req: NextRequest) {
  try {
    // Check authentication
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Check if user is admin/superuser
    const { connectDB } = await import('@/lib/mongodb')
    await connectDB()
    const User = (await import('@/models/User')).default
    const user = await User.findById(currentUser.userId)

    if (!user || (user.role !== 'admin' && user.role !== 'superuser')) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
    }

    // Parse request body
    const body = await req.json()
    const { urls, maxPages = 100, domain } = body

    // Validate
    if (!urls || !Array.isArray(urls) || urls.length === 0) {
      return NextResponse.json({ error: 'URLs array is required' }, { status: 400 })
    }

    // Domain isolation: only crawl for General domain
    if (domain && domain !== 'general') {
      return NextResponse.json(
        { error: 'Crawler is only available for General domain' },
        { status: 403 }
      )
    }

    // Validate URLs
    const validUrls = urls.filter((url: string) => {
      try {
        new URL(url)
        return true
      } catch {
        return false
      }
    })

    if (validUrls.length === 0) {
      return NextResponse.json({ error: 'No valid URLs provided' }, { status: 400 })
    }

    // Return immediately with crawl ID
    const crawlId = `crawl-${Date.now()}-${Math.random().toString(36).substring(7)}`

    // Store crawl status (in-memory for now, could use Redis/DB in production)
    ;(global as any).crawlJobs = (global as any).crawlJobs || {}
    ;(global as any).crawlJobs[crawlId] = {
      status: 'running',
      urlsQueued: validUrls.length,
      urlsCrawled: 0,
      urlsIndexed: 0,
      errors: 0,
      startTime: Date.now(),
    }

    // Start crawl in background (async, don't wait for completion)
    const crawler = new WebCrawler({ maxPages, domain: 'general' })
    const crawlPromise = crawler.startCrawl(validUrls, crawlId)

    // Process crawl in background
    crawlPromise
      .then(async (result) => {
        // Index crawled pages
        const indexer = new CrawlIndexer()
        const indexed = await indexer.indexCrawledPages(crawlId)

        // Update status
        if ((global as any).crawlJobs[crawlId]) {
          ;(global as any).crawlJobs[crawlId] = {
            ...(global as any).crawlJobs[crawlId],
            status: 'completed',
            urlsCrawled: result.crawled,
            urlsIndexed: indexed,
            errors: result.failed,
            completedTime: Date.now(),
          }
        }
      })
      .catch((error) => {
        console.error('[KRE-Crawl] Crawl failed:', error)
        if ((global as any).crawlJobs[crawlId]) {
          ;(global as any).crawlJobs[crawlId] = {
            ...(global as any).crawlJobs[crawlId],
            status: 'failed',
            error: error.message,
            completedTime: Date.now(),
          }
        }
      })

    return NextResponse.json(
      {
        status: 'started',
        crawlId,
        urlsQueued: validUrls.length,
        estimatedTime: Math.ceil(validUrls.length * 2), // Rough estimate: 2 seconds per URL
      },
      { status: 202 }
    )
  } catch (error: any) {
    console.error('[KRE-Crawl] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to start crawl' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/kre/crawl
 * Start a new crawl job (General domain only, admin) with KRE rate limiting.
 */
export const POST = withKreRateLimit(handlePost, { endpoint: 'kre-crawl' })
