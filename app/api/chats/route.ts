import { NextRequest, NextResponse } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import Chat from '@/models/Chat'
import { getCurrentUser } from '@/lib/auth'

export async function GET(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const searchParams = req.nextUrl.searchParams
    const includeArchived = searchParams.get('includeArchived') === 'true'
    const projectId = searchParams.get('projectId')

    await connectDB()

    const query: any = { userId: currentUser.userId }
    
    // Filter out archived chats by default
    if (!includeArchived) {
      query.archived = { $ne: true }
    }
    
    // Filter by project if specified
    if (projectId) {
      query.projectId = projectId === 'unassigned' ? null : projectId
    }

    const chats = await Chat.find(query)
      .sort({ pinned: -1, updatedAt: -1 }) // Pinned chats first, then by updatedAt
      .limit(50)
      .select('title domain projectId pinned archived createdAt updatedAt')

    return NextResponse.json({ chats })
  } catch (error: any) {
    console.error('Get chats error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get chats' },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const { title, messages, domain, projectId } = await req.json()

    if (!title || !messages) {
      return NextResponse.json(
        { error: 'Title and messages are required' },
        { status: 400 }
      )
    }

    await connectDB()

    const chat = await Chat.create({
      userId: currentUser.userId,
      title,
      messages,
      domain: domain || 'general',
      ...(projectId && { projectId }),
    })

    return NextResponse.json({ chat }, { status: 201 })
  } catch (error: any) {
    console.error('Create chat error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to create chat' },
      { status: 500 }
    )
  }
}
