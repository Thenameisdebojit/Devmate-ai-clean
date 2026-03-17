/**
 * Google Drive Files List
 * Lists files from user's Google Drive
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { connectDB } from '@/lib/mongodb'
import IntegrationToken from '@/models/IntegrationToken'
import { encrypt, decrypt } from '@/lib/encryption'

async function getAccessToken(userId: string): Promise<string | null> {
  try {
    await connectDB()
    
    const tokenDoc = await IntegrationToken.findOne({
      userId,
      provider: 'google_drive',
    })

    if (!tokenDoc) {
      return null
    }

    // Check if token is expired and refresh if needed
    if (tokenDoc.expiresAt > new Date()) {
      // Token is still valid, decrypt and return
      return decrypt(tokenDoc.accessToken)
    } else if (tokenDoc.refreshToken) {
      // Token expired, refresh it
      const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID
      const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET
      if (!clientId || !clientSecret) return null

      const decryptedRefreshToken = decrypt(tokenDoc.refreshToken)

      const refreshResponse = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          refresh_token: decryptedRefreshToken,
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'refresh_token',
        }),
      })

      if (refreshResponse.ok) {
        const refreshData = await refreshResponse.json()
        const newAccessToken = refreshData.access_token
        const expiresAt = new Date(Date.now() + (refreshData.expires_in * 1000))

        // Update token in database
        tokenDoc.accessToken = encrypt(newAccessToken)
        tokenDoc.expiresAt = expiresAt
        await tokenDoc.save()

        return newAccessToken
      }
    }

    return null
  } catch (error) {
    console.error('[Google Drive Files] Error getting access token:', error)
    return null
  }
}

export async function GET(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const accessToken = await getAccessToken(currentUser.id)
    if (!accessToken) {
      return NextResponse.json(
        { error: 'Not connected', message: 'Please connect your Google Drive account first' },
        { status: 401 }
      )
    }

    // List files from Google Drive
    const driveResponse = await fetch(
      'https://www.googleapis.com/drive/v3/files?pageSize=50&fields=files(id,name,mimeType,webViewLink,size)',
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    )

    if (!driveResponse.ok) {
      const errorData = await driveResponse.text()
      console.error('[Google Drive Files] API error:', errorData)
      return NextResponse.json(
        { error: 'Failed to fetch files from Google Drive' },
        { status: driveResponse.status }
      )
    }

    const driveData = await driveResponse.json()
    const files = (driveData.files || []).map((file: any) => ({
      id: file.id,
      name: file.name,
      mimeType: file.mimeType,
      webViewLink: file.webViewLink,
      size: file.size,
    }))

    return NextResponse.json({ files })
  } catch (error: any) {
    console.error('[Google Drive Files] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to list Google Drive files' },
      { status: 500 }
    )
  }
}
