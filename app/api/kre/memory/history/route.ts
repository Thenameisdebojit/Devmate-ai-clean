/**
 * KRE Memory History API
 * Get memory access history
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { AuditLogger } from '@/lib/kre/memory/MemoryAudit'

/**
 * GET /api/kre/memory/history
 * Get memory history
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
    const limit = parseInt(searchParams.get('limit') || '100')
    const startDate = searchParams.get('startDate')
      ? new Date(searchParams.get('startDate')!)
      : undefined
    const endDate = searchParams.get('endDate')
      ? new Date(searchParams.get('endDate')!)
      : undefined

    // Get history
    const auditLogger = new AuditLogger()
    const history = await auditLogger.getHistory(String(currentUser.userId), {
      projectId,
      limit,
      startDate,
      endDate,
    })

    return NextResponse.json({
      success: true,
      history: history.map((h) => ({
        action: h.action,
        memoryType: h.memoryType,
        query: h.query,
        timestamp: h.timestamp,
        metadata: h.metadata,
      })),
    })
  } catch (error: any) {
    console.error('[KRE-Memory-History] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get memory history' },
      { status: 500 }
    )
  }
}
