import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { Retriever } from '@/lib/rag/Retriever'
import { QueryRouter } from '@/lib/rag/QueryRouter'

/**
 * POST /api/rag/search
 * Search knowledge base
 */
export async function POST(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const body = await req.json()
    const { query, image, limit = 10, domain = 'general' } = body

    if (!query && !image) {
      return NextResponse.json(
        { error: 'Query text or image is required' },
        { status: 400 }
      )
    }

    const { connectDB } = await import('@/lib/mongodb')
    await connectDB()
    const User = (await import('@/models/User')).default
    const user = await User.findById(currentUser.userId)

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    // Get user groups
    const { AccessControl } = await import('@/lib/rag/AccessControl')
    const accessControl = new AccessControl()
    const userGroupIds = await accessControl.getUserGroups(String(user._id))

    // Classify query
    const queryRouter = new QueryRouter()
    const classification = await queryRouter.classify(query || '', !!image)

    // Retrieve results with domain filtering
    const retriever = new Retriever()
    const includeWeb = process.env.WEB_SEARCH_ENABLED === 'true'
    const results = await retriever.retrieve(
      classification.queryType,
      query || '',
      image,
      String(user._id),
      userGroupIds,
      limit,
      domain, // Domain filtering
      includeWeb // Web search integration
    )

    return NextResponse.json({
      success: true,
      queryType: classification.queryType,
      results: results.map((r) => ({
        assetId: r.assetId,
        score: r.score,
        content: r.content,
        modality: r.modality,
        source: r.source,
        url: r.url,
      })),
      count: results.length,
    })
  } catch (error: any) {
    console.error('[RAG-Search] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to search knowledge base' },
      { status: 500 }
    )
  }
}
