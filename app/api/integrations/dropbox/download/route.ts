/**
 * Dropbox File Download
 * Downloads file content from Dropbox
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
      provider: 'dropbox',
    })

    if (!tokenDoc) {
      return null
    }

    // Check if token is expired
    if (tokenDoc.expiresAt > new Date()) {
      return decrypt(tokenDoc.accessToken)
    }

    return null
  } catch (error) {
    console.error('[Dropbox Download] Error getting access token:', error)
    return null
  }
}

export async function POST(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const { filePath } = await req.json()

    if (!filePath) {
      return NextResponse.json({ error: 'File path is required' }, { status: 400 })
    }

    const accessToken = await getAccessToken(currentUser.id)
    if (!accessToken) {
      return NextResponse.json(
        { error: 'Not connected', message: 'Please connect your Dropbox account first' },
        { status: 401 }
      )
    }

    // Download file from Dropbox
    const fileResponse = await fetch('https://content.dropboxapi.com/2/files/download', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Dropbox-API-Arg': JSON.stringify({ path: filePath }),
      },
    })

    if (!fileResponse.ok) {
      const errorData = await fileResponse.text()
      console.error('[Dropbox Download] API error:', errorData)
      return NextResponse.json(
        { error: 'Failed to download file from Dropbox' },
        { status: fileResponse.status }
      )
    }

    // Get file content
    const content = await fileResponse.text()
    const metadataHeader = fileResponse.headers.get('dropbox-api-result')
    const metadata = metadataHeader ? JSON.parse(metadataHeader) : {}
    const fileName = metadata.name || filePath.split('/').pop() || 'file'

    return NextResponse.json({
      success: true,
      content,
      fileName,
      mimeType: metadata['.tag'] === 'file' ? 'application/octet-stream' : 'text/plain',
    })
  } catch (error: any) {
    console.error('[Dropbox Download] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to download file from Dropbox' },
      { status: 500 }
    )
  }
}
