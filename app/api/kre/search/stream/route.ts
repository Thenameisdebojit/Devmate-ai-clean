/**
 * KRE Search Streaming API Endpoint
 * Streams search results token-by-token using Server-Sent Events (SSE)
 * General domain only
 */

import { NextRequest } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { isKREEnabled } from '@/lib/kre/config'
import { KREStreamer } from '@/lib/kre/streaming/KREStreamer'
import { SSEFormatter } from '@/lib/kre/streaming/SSEFormatter'
import { withKreRateLimit } from '@/lib/kre/rateLimit/withKreRateLimit'
import { captureKreException } from '@/lib/kre/logging/KreSentry'

async function handleGet(req: NextRequest) {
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

    // Parse query parameters
    const searchParams = req.nextUrl.searchParams
    const query = searchParams.get('query')
    const projectId = searchParams.get('projectId')
    const domain = searchParams.get('domain')
    const conversationId = searchParams.get('conversationId')
    const thinkingEnabled = searchParams.get('thinkingEnabled') === 'true' || searchParams.get('thinkingEnabled') === '1'

    // Validate query
    if (!query || query.trim().length === 0) {
      return new Response('Query is required', { status: 400 })
    }

    // DOMAIN ISOLATION: KRE is General domain only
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

    // Create SSE stream
    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        try {
          const kreStreamer = new KREStreamer()

          // Stream search with token-by-token generation
          for await (const event of kreStreamer.streamSearchTokenByToken(query, {
            userId: String(user._id),
            groupIds: userGroupIds,
            projectId: projectId || undefined,
            conversationId: conversationId || undefined,
            thinkingEnabled,
          })) {
            // Format as SSE
            const sseEvent = SSEFormatter.format({
              event: event.type,
              data: event.data,
            })
            controller.enqueue(encoder.encode(sseEvent))
          }

          // Send done event
          const doneEvent = SSEFormatter.doneEvent({ success: true })
          controller.enqueue(encoder.encode(SSEFormatter.format(doneEvent)))
          controller.close()
        } catch (error: any) {
          console.error('[KRE-Search-Stream] Error:', error)
          
          // Capture exception in Sentry
          captureKreException(error, {
            endpoint: 'kre-search-stream',
            method: 'GET',
            userId: currentUser?.userId,
            query: query?.substring(0, 100), // Truncate for privacy
          })
          
          const errorEvent = SSEFormatter.errorEvent(error.message || 'Streaming failed')
          controller.enqueue(encoder.encode(SSEFormatter.format(errorEvent)))
          controller.close()
        }
      },
    })

    // Return SSE response
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no', // Disable nginx buffering
      },
    })
  } catch (error: any) {
    console.error('[KRE-Search-Stream] Error:', error)
    
    // Capture exception in Sentry
    captureKreException(error, {
      endpoint: 'kre-search-stream',
      method: 'GET',
      userId: currentUser?.userId,
    })
    
    return new Response(error.message || 'Failed to stream search', { status: 500 })
  }
}

/**
 * GET /api/kre/search/stream
 * Stream search results using Server-Sent Events (SSE)
 * Wrapped with General-domain KRE rate limiting.
 */
export const GET = withKreRateLimit(handleGet as any, { endpoint: 'kre-search-stream' })
