/**
 * Dropbox Files List
 * Lists files from user's Dropbox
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
      // Token is still valid, decrypt and return
      return decrypt(tokenDoc.accessToken)
    }

    // Token expired - Dropbox tokens can be refreshed if we have refresh_token
    // For now, return null to trigger re-authentication
    return null
  } catch (error) {
    console.error('[Dropbox Files] Error getting access token:', error)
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
        { error: 'Not connected', message: 'Please connect your Dropbox account first' },
        { status: 401 }
      )
    }

    // List files from Dropbox
    const dropboxResponse = await fetch('https://api.dropboxapi.com/2/files/list_folder', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        path: '',
        recursive: false,
        limit: 50,
      }),
    })

    if (!dropboxResponse.ok) {
      const errorData = await dropboxResponse.text()
      console.error('[Dropbox Files] API error:', errorData)
      return NextResponse.json(
        { error: 'Failed to fetch files from Dropbox' },
        { status: dropboxResponse.status }
      )
    }

    const dropboxData = await dropboxResponse.json()
    const files = (dropboxData.entries || [])
      .filter((entry: any) => entry['.tag'] === 'file')
      .map((file: any) => ({
        id: file.path_lower || file.id, // Use path as ID for Dropbox
        name: file.name,
        mimeType: file.path_lower?.endsWith('.pdf') 
          ? 'application/pdf' 
          : file.path_lower?.endsWith('.txt') 
          ? 'text/plain'
          : file.path_lower?.endsWith('.md')
          ? 'text/markdown'
          : 'application/octet-stream',
        path: file.path_lower,
        size: file.size,
      }))

    return NextResponse.json({ files })
  } catch (error: any) {
    console.error('[Dropbox Files] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to list Dropbox files' },
      { status: 500 }
    )
  }
}
