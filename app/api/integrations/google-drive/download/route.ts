/**
 * Google Drive File Download
 * Downloads file content from Google Drive
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { connectDB } from '@/lib/mongodb'
import IntegrationToken from '@/models/IntegrationToken'
import { decrypt } from '@/lib/encryption'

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
        const { encrypt } = await import('@/lib/encryption')
        tokenDoc.accessToken = encrypt(newAccessToken)
        tokenDoc.expiresAt = expiresAt
        await tokenDoc.save()

        return newAccessToken
      }
    }

    return null
  } catch (error) {
    console.error('[Google Drive Download] Error getting access token:', error)
    return null
  }
}

export async function POST(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const { fileId, mimeType } = await req.json()

    if (!fileId) {
      return NextResponse.json({ error: 'File ID is required' }, { status: 400 })
    }

    const accessToken = await getAccessToken(currentUser.id)
    if (!accessToken) {
      return NextResponse.json(
        { error: 'Not connected', message: 'Please connect your Google Drive account first' },
        { status: 401 }
      )
    }

    // Download file from Google Drive
    // For text-based files, use export or get with alt=media
    let downloadUrl = `https://www.googleapis.com/drive/v3/files/${fileId}`
    const params = new URLSearchParams()
    
    // For Google Docs/Sheets/Slides, we need to export them
    if (mimeType?.includes('application/vnd.google-apps')) {
      let exportMimeType = 'text/plain'
      if (mimeType.includes('document')) {
        exportMimeType = 'text/plain'
      } else if (mimeType.includes('spreadsheet')) {
        exportMimeType = 'text/csv'
      } else if (mimeType.includes('presentation')) {
        exportMimeType = 'text/plain'
      }
      downloadUrl = `https://www.googleapis.com/drive/v3/files/${fileId}/export`
      params.append('mimeType', exportMimeType)
    } else {
      params.append('alt', 'media')
    }

    const fileResponse = await fetch(`${downloadUrl}?${params.toString()}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })

    if (!fileResponse.ok) {
      const errorData = await fileResponse.text()
      console.error('[Google Drive Download] API error:', errorData)
      return NextResponse.json(
        { error: 'Failed to download file from Google Drive' },
        { status: fileResponse.status }
      )
    }

    // Get file content
    const content = await fileResponse.text()
    const fileName = fileResponse.headers.get('content-disposition')?.match(/filename="(.+)"/)?.[1] || 'file'

    return NextResponse.json({
      success: true,
      content,
      fileName,
      mimeType: fileResponse.headers.get('content-type') || mimeType,
    })
  } catch (error: any) {
    console.error('[Google Drive Download] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to download file from Google Drive' },
      { status: 500 }
    )
  }
}
