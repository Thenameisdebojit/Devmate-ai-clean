import { NextRequest } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { kreMetrics, getKrePrometheusMetrics } from '@/lib/kre/metrics/KreMetrics'

/**
 * GET /api/kre/metrics
 * Exposes KRE General-domain metrics in Prometheus text format.
 * Restricted to authenticated users (ideally admins/ops).
 */
export async function GET(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return new Response('Not authenticated', { status: 401 })
    }

    // Optional: enforce admin/superuser for metrics visibility
    const { connectDB } = await import('@/lib/mongodb')
    await connectDB()
    const User = (await import('@/models/User')).default
    const user = await User.findById(currentUser.userId)

    if (!user || (user.role !== 'admin' && user.role !== 'superuser')) {
      return new Response('Admin access required', { status: 403 })
    }

    const body = await getKrePrometheusMetrics()
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': kreMetrics.register.contentType,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error: any) {
    console.error('[KRE-Metrics] Error:', error)
    return new Response('Failed to get KRE metrics', { status: 500 })
  }
}

