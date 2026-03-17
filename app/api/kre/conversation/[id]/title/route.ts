/**
 * KRE Conversation Title API
 * Update conversation title
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { ConversationManager } from '@/lib/kre/conversation/ConversationManager'
import { withKreRateLimit } from '@/lib/kre/rateLimit/withKreRateLimit'

const conversationManager = new ConversationManager()

/**
 * PATCH /api/kre/conversation/[id]/title
 * Update conversation title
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

    const body = await req.json()
    const { title } = body

    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return NextResponse.json({ error: 'Title is required' }, { status: 400 })
    }

    await conversationManager.updateTitle(
      params.id,
      String(currentUser.userId),
      title.trim()
    )

    return NextResponse.json({
      success: true,
      message: 'Title updated',
    })
  } catch (error: any) {
    console.error('[KRE-Conversation] Error updating title:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to update title' },
      { status: 500 }
    )
  }
})
