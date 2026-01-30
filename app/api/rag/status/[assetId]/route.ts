import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'

/**
 * GET /api/rag/status/[assetId]
 * Get processing status of an asset
 */
export async function GET(
  req: NextRequest,
  { params }: { params: { assetId: string } }
) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const { connectDB } = await import('@/lib/mongodb')
    await connectDB()
    const RAGAsset = (await import('@/models/RAGAsset')).default
    const KnowledgeAsset = (await import('@/models/KnowledgeAsset')).default

    // Get both RAGAsset and KnowledgeAsset
    const [asset, knowledgeAsset] = await Promise.all([
      RAGAsset.findOne({ assetId: params.assetId }),
      KnowledgeAsset.findOne({ assetId: params.assetId }),
    ])

    if (!asset) {
      return NextResponse.json(
        { error: 'Asset not found' },
        { status: 404 }
      )
    }

    // Check access control
    if (asset.userId !== String(currentUser.userId)) {
      // Check if user has access via groups
      const { AccessControl } = await import('@/lib/rag/AccessControl')
      const accessControl = new AccessControl()
      const canAccess = await accessControl.canAccessAsset(
        String(currentUser.userId),
        params.assetId
      )

      if (!canAccess) {
        return NextResponse.json(
          { error: 'Access denied' },
          { status: 403 }
        )
      }
    }

    // Get chunk count from KnowledgeAsset or count chunks
    let chunksCount = knowledgeAsset?.chunksCount || 0
    if (chunksCount === 0) {
      const RAGChunk = (await import('@/models/RAGChunk')).default
      chunksCount = await RAGChunk.countDocuments({ assetId: params.assetId })
    }

    // Calculate progress based on status
    let progress = 0
    const status = knowledgeAsset?.status || asset.status
    switch (status) {
      case 'ready':
        progress = 100
        break
      case 'embedding':
        progress = 75
        break
      case 'chunking':
        progress = 50
        break
      case 'processing':
        progress = 25
        break
      case 'pending':
        progress = 0
        break
      case 'failed':
        progress = 0
        break
    }

    return NextResponse.json({
      success: true,
      asset: {
        assetId: asset.assetId,
        filename: asset.filename,
        status: knowledgeAsset?.status || asset.status,
        modality: asset.modality,
        error: knowledgeAsset?.error || asset.error,
        uploadedAt: asset.uploadedAt,
        processedAt: knowledgeAsset?.processedAt || asset.processedAt,
        chunksCount,
        progress,
        metadata: knowledgeAsset?.metadata || {},
      },
    })
  } catch (error: any) {
    console.error('[RAG-Status] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get asset status' },
      { status: 500 }
    )
  }
}
