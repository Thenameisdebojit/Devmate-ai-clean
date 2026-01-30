/**
 * KRE Memory Clear API
 * Clear memory for user/project
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { MemoryManager } from '@/lib/kre/memory/MemoryManager'
import { MemorySafety } from '@/lib/kre/memory/MemorySafety'

/**
 * POST /api/kre/memory/clear
 * Clear memory
 */
export async function POST(req: NextRequest) {
  try {
    // Check authentication
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Parse request body
    const body = await req.json()
    const { projectId, memoryType } = body

    const userId = String(currentUser.userId)

    // Clear memory
    const memoryManager = new MemoryManager()
    const memorySafety = new MemorySafety()

    if (memoryType === 'all') {
      await memoryManager.clear(userId, projectId)
    } else if (memoryType === 'query') {
      const { QueryMemory } = await import('@/lib/kre/memory/QueryMemory')
      const queryMemory = new QueryMemory()
      await queryMemory.clear(userId, projectId)
    } else if (memoryType === 'context') {
      const { ContextMemory } = await import('@/lib/kre/memory/ContextMemory')
      const contextMemory = new ContextMemory()
      await contextMemory.clear(userId, projectId)
    } else if (memoryType === 'user') {
      const { UserMemory } = await import('@/lib/kre/memory/UserMemory')
      const userMemory = new UserMemory()
      await userMemory.clear(userId)
    } else if (memoryType === 'project' && projectId) {
      const { ProjectMemory } = await import('@/lib/kre/memory/ProjectMemory')
      const projectMemory = new ProjectMemory()
      await projectMemory.clear(projectId, userId)
    }

    // Log clear action
    await memorySafety.logAccess(
      userId,
      'clear',
      memoryType as 'query' | 'context' | 'user' | 'project',
      { projectId }
    )

    return NextResponse.json({
      success: true,
      message: 'Memory cleared successfully',
    })
  } catch (error: any) {
    console.error('[KRE-Memory-Clear] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to clear memory' },
      { status: 500 }
    )
  }
}
