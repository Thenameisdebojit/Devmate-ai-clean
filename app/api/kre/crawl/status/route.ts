/**
 * KRE Crawler Status API Endpoint
 * Admin-only endpoint to check crawl job status
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { CrawlerScheduler } from '@/lib/kre/crawler/CrawlerScheduler'
import { withKreRateLimit } from '@/lib/kre/rateLimit/withKreRateLimit'

async function handleGet(req: NextRequest) {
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

    // Get crawl ID from query params
    const { searchParams } = new URL(req.url)
    const crawlId = searchParams.get('crawlId')

    // Get crawl status from global store (in production, use Redis/DB)
    const crawlJobs = (global as any).crawlJobs || {}
    
    if (crawlId) {
      const job = crawlJobs[crawlId]
      if (!job) {
        return NextResponse.json({ error: 'Crawl job not found' }, { status: 404 })
      }

      return NextResponse.json({
        crawlId,
        status: job.status,
        urlsCrawled: job.urlsCrawled || 0,
        urlsQueued: job.urlsQueued || 0,
        urlsIndexed: job.urlsIndexed || 0,
        errors: job.errors || 0,
        startTime: new Date(job.startTime).toISOString(),
        estimatedCompletion: job.status === 'running' 
          ? new Date(job.startTime + (job.urlsQueued * 2000)).toISOString()
          : undefined,
        completedTime: job.completedTime ? new Date(job.completedTime).toISOString() : undefined,
        error: job.error,
      })
    } else {
      // Return all crawl jobs
      return NextResponse.json({
        jobs: Object.entries(crawlJobs).map(([id, job]: [string, any]) => ({
          crawlId: id,
          status: job.status,
          urlsCrawled: job.urlsCrawled || 0,
          urlsQueued: job.urlsQueued || 0,
          startTime: new Date(job.startTime).toISOString(),
        })),
      })
    }
  } catch (error: any) {
    console.error('[KRE-Crawl-Status] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get crawl status' },
      { status: 500 }
    )
  }
}

/**
 * GET /api/kre/crawl/status
 * Get crawl job status (General domain admin) with KRE rate limiting.
 */
export const GET = withKreRateLimit(handleGet, { endpoint: 'kre-crawl-status' })
