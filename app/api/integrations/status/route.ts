/**
 * Integration Status
 * Returns connection status for all cloud providers
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { connectDB } from '@/lib/mongodb'
import IntegrationToken from '@/models/IntegrationToken'

export async function GET(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    await connectDB()

    const tokens = await IntegrationToken.find({
      userId: currentUser.id,
    })

    const status = {
      google_drive: {
        connected: false,
        expiresAt: null as Date | null,
      },
      dropbox: {
        connected: false,
        expiresAt: null as Date | null,
      },
    }

    tokens.forEach((token) => {
      if (token.provider === 'google_drive') {
        status.google_drive.connected = token.expiresAt > new Date()
        status.google_drive.expiresAt = token.expiresAt
      } else if (token.provider === 'dropbox') {
        status.dropbox.connected = token.expiresAt > new Date()
        status.dropbox.expiresAt = token.expiresAt
      }
    })

    return NextResponse.json({ status })
  } catch (error: any) {
    console.error('[Integration Status] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get integration status' },
      { status: 500 }
    )
  }
}
