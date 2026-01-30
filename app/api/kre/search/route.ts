/**
 * KRE Search API Endpoint
 * New route for Knowledge Retrieval Engine (General domain only)
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { KREEngine } from '@/lib/kre/KREEngine'
import { isKREEnabled } from '@/lib/kre/config'

/**
 * POST /api/kre/search
 * Search using Knowledge Retrieval Engine (General domain only)
 */
export async function POST(req: NextRequest) {
  try {
    // Check authentication
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Check if KRE is enabled
    if (!isKREEnabled()) {
      return NextResponse.json({ error: 'KRE is disabled' }, { status: 503 })
    }

    // Parse request body
    const body = await req.json()
    const { query, projectId, domain } = body

    // Validate query
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      return NextResponse.json({ error: 'Query is required' }, { status: 400 })
    }

    // KRE is General domain only
    if (domain && domain !== 'general') {
      return NextResponse.json(
        { error: 'KRE is only available for General domain' },
        { status: 403 }
      )
    }

    // Get user groups for access control
    const { connectDB } = await import('@/lib/mongodb')
    await connectDB()
    const User = (await import('@/models/User')).default
    const user = await User.findById(currentUser.userId)

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const { AccessControl } = await import('@/lib/rag/AccessControl')
    const accessControl = new AccessControl()
    const userGroupIds = await accessControl.getUserGroups(String(user._id))

    // Execute KRE search
    const kreEngine = new KREEngine()
    const response = await kreEngine.search(query, {
      userId: String(user._id),
      groupIds: userGroupIds,
      projectId: projectId || undefined,
    })

    return NextResponse.json({
      success: true,
      ...response,
    })
  } catch (error: any) {
    console.error('[KRE-Search] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to search' },
      { status: 500 }
    )
  }
}
