/**
 * KRE Feedback API (Phase 2 production)
 * POST /api/kre/feedback — "Was this accurate?" for General domain answers.
 * Stores in MongoDB for accuracy rate and NPS aggregation.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { connectDB } from '@/lib/mongodb'
import KREFeedback from '@/models/KREFeedback'

export const runtime = 'nodejs'

const COMMENT_MAX_LENGTH = 2000

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    let body: { answerId?: string; response_accurate?: boolean; comment?: string; query?: string } = {}
    try {
      body = await req.json()
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON body' },
        { status: 400 }
      )
    }

    const { answerId, response_accurate, comment, query } = body

    if (!answerId || typeof answerId !== 'string' || answerId.trim().length === 0) {
      return NextResponse.json(
        { error: 'answerId is required and must be a non-empty string' },
        { status: 400 }
      )
    }

    if (typeof response_accurate !== 'boolean') {
      return NextResponse.json(
        { error: 'response_accurate is required and must be a boolean' },
        { status: 400 }
      )
    }

    const commentTrimmed =
      typeof comment === 'string' ? comment.trim().slice(0, COMMENT_MAX_LENGTH) : undefined

    await connectDB()

    const queryTrimmed = typeof query === 'string' ? query.trim().slice(0, 2048) : undefined

    await KREFeedback.findOneAndUpdate(
      { answerId: answerId.trim(), userId: user.userId },
      {
        $set: {
          response_accurate,
          comment: commentTrimmed || undefined,
          query: queryTrimmed,
          domain: 'general',
          updatedAt: new Date(),
        },
      },
      { upsert: true, new: true }
    )

    return NextResponse.json({ status: 'ok', message: 'Feedback recorded' })
  } catch (err: any) {
    console.error('[KRE Feedback]', err?.message || err)
    return NextResponse.json(
      { error: 'Failed to record feedback' },
      { status: 500 }
    )
  }
}
