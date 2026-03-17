/**
 * Hallucination Analytics API Endpoint
 * Returns hallucination metrics and statistics
 * General domain only
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { HallucinationTracker } from '@/lib/kre/analytics/HallucinationTracker'
import { withKreRateLimit } from '@/lib/kre/rateLimit/withKreRateLimit'

async function handleGet(req: NextRequest) {
  try {
    // Check authentication
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Check if user is admin
    const { connectDB } = await import('@/lib/mongodb')
    await connectDB()
    const User = (await import('@/models/User')).default
    const user = await User.findById(currentUser.userId)

    if (!user || (user.role !== 'admin' && user.role !== 'superuser')) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
    }

    // Parse query parameters
    const searchParams = req.nextUrl.searchParams
    const date = searchParams.get('date') || new Date().toISOString().split('T')[0]
    const domain = searchParams.get('domain') || 'general'

    // DOMAIN ISOLATION: Only General domain
    if (domain !== 'general') {
      return NextResponse.json(
        { error: 'Analytics only available for General domain' },
        { status: 403 }
      )
    }

    const tracker = new HallucinationTracker()
    const stats = await tracker.getDailyStats(date, domain)
    const thresholdCheck = await tracker.checkThreshold(domain)

    return NextResponse.json({
      date,
      domain,
      stats,
      thresholdCheck,
    })
  } catch (error: any) {
    console.error('[KRE-Analytics] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get analytics' },
      { status: 500 }
    )
  }
}

/**
 * GET /api/kre/analytics/hallucination
 * Get hallucination statistics (General domain, admin) with KRE rate limiting.
 */
export const GET = withKreRateLimit(handleGet, { endpoint: 'kre-hallucination-analytics' })
