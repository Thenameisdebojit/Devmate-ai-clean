/**
 * KRE Memory Statistics API
 * Get memory statistics for user/project
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { MemoryManager } from '@/lib/kre/memory/MemoryManager'

/**
 * GET /api/kre/memory/stats
 * Get memory statistics
 */
export async function GET(req: NextRequest) {
  try {
    // Check authentication
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Parse query parameters
    const { searchParams } = new URL(req.url)
    const projectId = searchParams.get('projectId') || undefined

    // Get memory stats
    const memoryManager = new MemoryManager()
    const stats = await memoryManager.getStats(String(currentUser.userId), projectId)

    return NextResponse.json({
      success: true,
      stats,
    })
  } catch (error: any) {
    console.error('[KRE-Memory-Stats] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get memory stats' },
      { status: 500 }
    )
  }
}
