/**
 * Dropbox OAuth Authentication
 * Initiates OAuth flow for Dropbox integration
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'

export async function GET(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Check if Dropbox OAuth is configured
    const appKey = process.env.DROPBOX_APP_KEY
    if (!appKey) {
      return NextResponse.json(
        { 
          error: 'Dropbox integration not configured',
          message: 'Please configure DROPBOX_APP_KEY in environment variables'
        },
        { status: 503 }
      )
    }

    // Generate OAuth URL
    const redirectUri = `${req.nextUrl.origin}/api/integrations/dropbox/callback`
    const authUrl = `https://www.dropbox.com/oauth2/authorize?client_id=${appKey}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&token_access_type=offline`

    return NextResponse.json({
      success: true,
      authUrl,
    })
  } catch (error: any) {
    console.error('[Dropbox Auth] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to initiate Dropbox authentication' },
      { status: 500 }
    )
  }
}
