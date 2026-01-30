import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { migrateUserRole } from '@/../../scripts/migrate-user-roles'

/**
 * POST /api/admin/migrate-roles
 * Run user role migration (admin only or first-time setup)
 */
export async function POST(req: NextRequest) {
  try {
    const { connectDB } = await import('@/lib/mongodb')
    await connectDB()
    const User = (await import('@/models/User')).default

    // Check if this is first-time setup (no admins exist)
    const adminCount = await User.countDocuments({ role: 'admin' })
    const isFirstTimeSetup = adminCount === 0

    // If not first-time setup, require admin authentication
    if (!isFirstTimeSetup) {
      const currentUser = await getCurrentUser()
      if (!currentUser) {
        return NextResponse.json(
          { error: 'Not authenticated' },
          { status: 401 }
        )
      }

      const admin = await User.findById(currentUser.userId)
      if (!admin || admin.role !== 'admin') {
        return NextResponse.json(
          { error: 'Admin access required' },
          { status: 403 }
        )
      }
    }

    const body = await req.json()
    const options = {
      email: body.email,
      userId: body.userId,
      role: body.role || (isFirstTimeSetup ? 'admin' : 'super_user'),
      setFirstUserAsAdmin: body.setFirstUserAsAdmin || isFirstTimeSetup,
    }

    const result = await migrateUserRole(options)

    if (result.success) {
      return NextResponse.json({
        success: true,
        message: result.message,
        user: result.user,
      })
    } else {
      return NextResponse.json(
        { error: result.message },
        { status: 400 }
      )
    }
  } catch (error: any) {
    console.error('[Admin API] Error migrating roles:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to migrate roles' },
      { status: 500 }
    )
  }
}
