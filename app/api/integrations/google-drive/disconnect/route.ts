/**
 * Google Drive Disconnect
 * Revokes access and removes stored tokens
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { connectDB } from '@/lib/mongodb'
import IntegrationToken from '@/models/IntegrationToken'
import { decrypt } from '@/lib/encryption'

export async function POST(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    await connectDB()

    // Get stored token to revoke it
    const tokenDoc = await IntegrationToken.findOne({
      userId: currentUser.id,
      provider: 'google_drive',
    })

    if (tokenDoc) {
      // Revoke the token with Google
      try {
        const accessToken = decrypt(tokenDoc.accessToken)
        await fetch('https://oauth2.googleapis.com/revoke', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            token: accessToken,
          }),
        })
      } catch (error) {
        console.warn('[Google Drive Disconnect] Failed to revoke token with Google:', error)
        // Continue with deletion even if revocation fails
      }

      // Delete token from database
      await IntegrationToken.deleteOne({
        userId: currentUser.id,
        provider: 'google_drive',
      })
    }

    return NextResponse.json({ success: true, message: 'Google Drive disconnected successfully' })
  } catch (error: any) {
    console.error('[Google Drive Disconnect] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to disconnect Google Drive' },
      { status: 500 }
    )
  }
}
