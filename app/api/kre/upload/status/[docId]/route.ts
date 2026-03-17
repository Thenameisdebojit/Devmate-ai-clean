import { NextRequest, NextResponse } from 'next/server'
import { getRedisClient } from '@/lib/cache/RedisClient'

const STATUS_KEY_PREFIX = process.env.UPLOAD_STATUS_KEY_PREFIX || 'kre-general:upload:status:'

/**
 * GET /api/kre/upload/status/[docId]
 * Returns processing status for an uploaded document (e.g. audio).
 * Reads from Redis (same key as Python upload service). Includes summary and diarized_segments when completed.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ docId: string }> }
) {
  try {
    const { docId } = await params
    if (!docId) {
      return NextResponse.json({ error: 'docId required' }, { status: 400 })
    }
    const redis = getRedisClient()
    const key = `${STATUS_KEY_PREFIX}${docId}`
    const raw = await redis.get(key)
    if (raw == null) {
      return NextResponse.json({ error: 'Upload not found' }, { status: 404 })
    }
    const data = JSON.parse(raw) as Record<string, unknown>
    return NextResponse.json(data)
  } catch (error: any) {
    console.error('[KRE Upload Status] Error:', error)
    const msg =
      error?.message?.includes('Redis') || error?.code === 'ECONNREFUSED'
        ? 'Status unavailable (Redis). Ensure Redis is running (start.bat).'
        : error?.message || 'Failed to get upload status'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
