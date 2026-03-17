/**
 * KRE Conversation Detail API
 * Get, update, and delete individual conversations
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { ConversationManager } from '@/lib/kre/conversation/ConversationManager'
import { withKreRateLimit } from '@/lib/kre/rateLimit/withKreRateLimit'

const conversationManager = new ConversationManager()

/**
 * GET /api/kre/conversation/[id]
 * Get conversation by ID
 */
export const GET = withKreRateLimit(async (
  req: NextRequest,
  { params }: { params: { id: string } }
) => {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const conversation = await conversationManager.getConversation(
      params.id,
      String(currentUser.userId)
    )

    if (!conversation) {
      return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })
    }

    return NextResponse.json({
      success: true,
      conversation: {
        conversationId: conversation.conversationId,
        title: conversation.title,
        messages: conversation.messages,
        metadata: conversation.metadata,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
      },
    })
  } catch (error: any) {
    console.error('[KRE-Conversation] Error getting conversation:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get conversation' },
      { status: 500 }
    )
  }
})

/**
 * PATCH /api/kre/conversation/[id]
 * Update conversation (e.g. projectId)
 */
export const PATCH = withKreRateLimit(async (
  req: NextRequest,
  { params }: { params: { id: string } }
) => {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }
    const body = await req.json().catch(() => ({}))
    const { projectId } = body
    if (projectId !== undefined && projectId !== null && typeof projectId !== 'string') {
      return NextResponse.json({ error: 'projectId must be a string or null' }, { status: 400 })
    }
    const ok = await conversationManager.updateProjectId(
      params.id,
      String(currentUser.userId),
      projectId ?? null
    )
    if (!ok) {
      return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('[KRE-Conversation] Error updating conversation:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to update conversation' },
      { status: 500 }
    )
  }
})

/**
 * DELETE /api/kre/conversation/[id]
 * Delete conversation
 */
export const DELETE = withKreRateLimit(async (
  req: NextRequest,
  { params }: { params: { id: string } }
) => {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const deleted = await conversationManager.deleteConversation(
      params.id,
      String(currentUser.userId)
    )

    if (!deleted) {
      return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })
    }

    return NextResponse.json({
      success: true,
      message: 'Conversation deleted',
    })
  } catch (error: any) {
    console.error('[KRE-Conversation] Error deleting conversation:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to delete conversation' },
      { status: 500 }
    )
  }
})
