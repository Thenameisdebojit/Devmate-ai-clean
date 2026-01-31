/**
 * KRE Streaming Search Endpoint
 * Streams search results progressively
 */

import { NextRequest } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { isKREEnabled } from '@/lib/kre/config'
import { KREStreamer } from '@/lib/kre/streaming/KREStreamer'

/**
 * POST /api/kre/search/stream
 * Stream search results
 */
export async function POST(req: NextRequest) {
  try {
    // Check authentication
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return new Response('Not authenticated', { status: 401 })
    }

    // Check if KRE is enabled
    if (!isKREEnabled()) {
      return new Response('KRE is disabled', { status: 503 })
    }

    // Parse request body
    const body = await req.json()
    const { query, projectId, domain } = body

    // Validate query
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      return new Response('Query is required', { status: 400 })
    }

    // DOMAIN ISOLATION: KRE is General domain only
    // This ensures KRE streaming is never used by other domains
    if (domain && domain !== 'general') {
      return new Response('KRE is only available for General domain', { status: 403 })
    }

    // Get user groups for access control
    const { connectDB } = await import('@/lib/mongodb')
    await connectDB()
    const User = (await import('@/models/User')).default
    const user = await User.findById(currentUser.userId)

    if (!user) {
      return new Response('User not found', { status: 404 })
    }

    const { AccessControl } = await import('@/lib/rag/AccessControl')
    const accessControl = new AccessControl()
    const userGroupIds = await accessControl.getUserGroups(String(user._id))

    // Create streamer and stream
    const streamer = new KREStreamer()
    const readableStream = streamer.createReadableStream(query, {
      userId: String(user._id),
      groupIds: userGroupIds,
      projectId: projectId || undefined,
    })

    return new Response(readableStream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    })
  } catch (error: any) {
    console.error('[KRE-Search-Stream] Error:', error)
    return new Response(error.message || 'Failed to stream search', { status: 500 })
  }
}
