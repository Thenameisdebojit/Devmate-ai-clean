import { NextResponse } from 'next/server'

/** Returns whether the news (GNews) API is configured. Does not expose the key. */
export async function GET() {
  const apiKey = process.env.GNEWS_API_KEY
  const configured = Boolean(apiKey)
  
  // Log for debugging (without exposing the key)
  if (configured) {
    console.log('[discover/status] GNEWS_API_KEY is configured, length:', apiKey?.length)
  } else {
    console.warn('[discover/status] GNEWS_API_KEY is NOT configured')
  }
  
  return NextResponse.json({ 
    configured,
    // Include hint about env file location for debugging
    hint: configured ? undefined : 'Make sure GNEWS_API_KEY is set in .env.local or .env file'
  })
}
