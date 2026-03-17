/**
 * Dropbox OAuth Callback
 * Handles OAuth callback from Dropbox and stores tokens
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
      console.error('[Dropbox Callback] OAuth error:', error)
      return NextResponse.redirect(new URL('/domain/general?error=oauth_failed', req.url))
    }

    if (!code) {
      return NextResponse.redirect(new URL('/domain/general?error=no_code', req.url))
    }

    const appKey = process.env.DROPBOX_APP_KEY
    const appSecret = process.env.DROPBOX_APP_SECRET
    const redirectUri = `${req.nextUrl.origin}/api/integrations/dropbox/callback`

    if (!appKey || !appSecret) {
      return NextResponse.redirect(new URL('/domain/general?error=not_configured', req.url))
    }

    // Exchange code for tokens
    // Dropbox requires Basic Auth with app key:secret
    const basicAuth = Buffer.from(`${appKey}:${appSecret}`).toString('base64')
    const tokenResponse = await fetch('https://api.dropbox.com/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${basicAuth}`,
      },
      body: new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
      }),
    })

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.text()
      console.error('[Dropbox Callback] Token exchange failed:', errorData)
      return NextResponse.redirect(new URL('/domain/general?error=token_exchange_failed', req.url))
    }

    const tokenData = await tokenResponse.json()
    const { access_token, refresh_token, expires_in } = tokenData

    // Connect to database
    await connectDB()

    // Encrypt tokens before storing
    const encryptedAccessToken = encrypt(access_token)
    const encryptedRefreshToken = refresh_token ? encrypt(refresh_token) : undefined

    // Calculate expiration time (Dropbox tokens typically last 4 hours, but use provided value or default)
    const expiresAt = new Date(Date.now() + (expires_in ? expires_in * 1000 : 3600000))

    // Store or update tokens in database
    await IntegrationToken.findOneAndUpdate(
      { userId: currentUser.id, provider: 'dropbox' },
      {
        userId: currentUser.id,
        provider: 'dropbox',
        accessToken: encryptedAccessToken,
        refreshToken: encryptedRefreshToken,
        expiresAt,
      },
      { upsert: true, new: true }
    )

    return NextResponse.redirect(new URL('/domain/general?success=dropbox_connected', req.url))
  } catch (error: any) {
    console.error('[Dropbox Callback] Error:', error)
    return NextResponse.redirect(new URL('/domain/general?error=callback_error', req.url))
  }
}
