/**
 * KRE Conversation API
 * Create and list conversations for General domain
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { ConversationManager } from '@/lib/kre/conversation/ConversationManager'
import { withKreRateLimit } from '@/lib/kre/rateLimit/withKreRateLimit'

const conversationManager = new ConversationManager()

/**
 * POST /api/kre/conversation
 * Create a new conversation
 */
export const POST = withKreRateLimit(async (req: NextRequest) => {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const body = await req.json()
    const { title, projectId, focusMode } = body

    const conversationId = await conversationManager.createConversation({
      userId: String(currentUser.userId),
      domain: 'general', // Strict General domain isolation
      projectId,
      focusMode,
      title,
    })

    return NextResponse.json({
      success: true,
      conversationId,
    })
  } catch (error: any) {
    console.error('[KRE-Conversation] Error creating conversation:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to create conversation' },
      { status: 500 }
    )
  }
})

/**
 * GET /api/kre/conversation
 * List user conversations
 */
export const GET = withKreRateLimit(async (req: NextRequest) => {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const limit = parseInt(searchParams.get('limit') || '50')

    const conversations = await conversationManager.getUserConversations(
      String(currentUser.userId),
      limit
    )

    return NextResponse.json({
      success: true,
      conversations: conversations.map((conv) => ({
        conversationId: conv.conversationId,
        title: conv.title,
        messageCount: conv.messages.length,
        createdAt: conv.createdAt,
        updatedAt: conv.updatedAt,
        metadata: conv.metadata,
      })),
    })
  } catch (error: any) {
    console.error('[KRE-Conversation] Error listing conversations:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to list conversations' },
      { status: 500 }
    )
  }
})
