/**
 * Google Drive OAuth Authentication
 * Initiates OAuth flow for Google Drive integration
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'

export async function GET(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Check if Google OAuth is configured
    const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID
    if (!clientId) {
      return NextResponse.json(
        { 
          error: 'Google Drive integration not configured',
          message: 'Please configure GOOGLE_DRIVE_CLIENT_ID in environment variables'
        },
        { status: 503 }
      )
    }

    // Generate OAuth URL
    const redirectUri = `${req.nextUrl.origin}/api/integrations/google-drive/callback`
    const scope = 'https://www.googleapis.com/auth/drive.readonly'
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${encodeURIComponent(scope)}&access_type=offline&prompt=consent`

    return NextResponse.json({
      success: true,
      authUrl,
    })
  } catch (error: any) {
    console.error('[Google Drive Auth] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to initiate Google Drive authentication' },
      { status: 500 }
    )
  }
}
