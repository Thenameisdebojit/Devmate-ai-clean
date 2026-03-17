import { NextRequest, NextResponse } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import Project from '@/models/Project'
import { getCurrentUser } from '@/lib/auth'

export async function GET() {
  try {
    const currentUser = await getCurrentUser()
    
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    await connectDB()

    const projects = await Project.find({ userId: currentUser.userId })
      .sort({ updatedAt: -1 })
      .select('name description color createdAt updatedAt')

    return NextResponse.json({ projects })
  } catch (error: any) {
    console.error('Get projects error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get projects' },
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

    const { name, description, color } = await req.json()

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: 'Project name is required' },
        { status: 400 }
      )
    }

    await connectDB()

    const project = await Project.create({
      userId: currentUser.userId,
      name: name.trim(),
      description: description?.trim(),
      color: color || '#21808d',
    })

    return NextResponse.json({ project }, { status: 201 })
  } catch (error: any) {
    console.error('Create project error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to create project' },
      { status: 500 }
    )
  }
}
