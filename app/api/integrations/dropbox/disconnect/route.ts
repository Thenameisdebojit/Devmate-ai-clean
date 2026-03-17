/**
 * Dropbox Disconnect
 * Revokes access and removes stored tokens
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { connectDB } from '@/lib/mongodb'
import IntegrationToken from '@/models/IntegrationToken'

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
      provider: 'dropbox',
    })

    if (tokenDoc) {
      // Revoke the token with Dropbox
      try {
        const { decrypt } = await import('@/lib/encryption')
        const accessToken = decrypt(tokenDoc.accessToken)
        await fetch('https://api.dropboxapi.com/2/auth/token/revoke', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        })
      } catch (error) {
        console.warn('[Dropbox Disconnect] Failed to revoke token with Dropbox:', error)
        // Continue with deletion even if revocation fails
      }

      // Delete token from database
      await IntegrationToken.deleteOne({
        userId: currentUser.id,
        provider: 'dropbox',
      })
    }

    return NextResponse.json({ success: true, message: 'Dropbox disconnected successfully' })
  } catch (error: any) {
    console.error('[Dropbox Disconnect] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to disconnect Dropbox' },
      { status: 500 }
    )
  }
}
