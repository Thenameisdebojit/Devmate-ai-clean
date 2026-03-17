/**
 * Google Drive OAuth Callback
 * Handles OAuth callback from Google and stores tokens
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { connectDB } from '@/lib/mongodb'
import IntegrationToken from '@/models/IntegrationToken'
import { encrypt } from '@/lib/encryption'

export async function GET(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.redirect(new URL('/domain/general?error=auth_required', req.url))
    }

    const code = req.nextUrl.searchParams.get('code')
    const error = req.nextUrl.searchParams.get('error')

    if (error) {
      console.error('[Google Drive Callback] OAuth error:', error)
      return NextResponse.redirect(new URL('/domain/general?error=oauth_failed', req.url))
    }

    if (!code) {
      return NextResponse.redirect(new URL('/domain/general?error=no_code', req.url))
    }

    const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID
    const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET
    const redirectUri = `${req.nextUrl.origin}/api/integrations/google-drive/callback`

    if (!clientId || !clientSecret) {
      return NextResponse.redirect(new URL('/domain/general?error=not_configured', req.url))
    }

    // Exchange code for tokens
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    })

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.text()
      console.error('[Google Drive Callback] Token exchange failed:', errorData)
      return NextResponse.redirect(new URL('/domain/general?error=token_exchange_failed', req.url))
    }

    const tokenData = await tokenResponse.json()
    const { access_token, refresh_token, expires_in } = tokenData

    // Connect to database
    await connectDB()

    // Encrypt tokens before storing
    const encryptedAccessToken = encrypt(access_token)
    const encryptedRefreshToken = refresh_token ? encrypt(refresh_token) : undefined

    // Calculate expiration time
    const expiresAt = new Date(Date.now() + (expires_in * 1000))

    // Store or update tokens in database
    await IntegrationToken.findOneAndUpdate(
      { userId: currentUser.id, provider: 'google_drive' },
      {
        userId: currentUser.id,
        provider: 'google_drive',
        accessToken: encryptedAccessToken,
        refreshToken: encryptedRefreshToken,
        expiresAt,
      },
      { upsert: true, new: true }
    )

    return NextResponse.redirect(new URL('/domain/general?success=google_drive_connected', req.url))
  } catch (error: any) {
    console.error('[Google Drive Callback] Error:', error)
    return NextResponse.redirect(new URL('/domain/general?error=callback_error', req.url))
  }
}
