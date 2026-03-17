import { NextResponse } from 'next/server'

/**
 * Test endpoint to validate GNews API key and diagnose issues
 * GET /api/discover/test
 */
export async function GET() {
  const apiKey = process.env.GNEWS_API_KEY
  
  if (!apiKey) {
    return NextResponse.json({
      configured: false,
      error: 'GNEWS_API_KEY not found in environment',
      hint: 'Make sure GNEWS_API_KEY is set in .env.local or .env file',
      envCheck: {
        hasKey: false,
        keyLength: 0,
      }
    }, { status: 503 })
  }

  // Test the API key with a simple request
  try {
    const testUrl = new URL('https://gnews.io/api/v4/top-headlines')
    testUrl.searchParams.set('apikey', apiKey)
    testUrl.searchParams.set('category', 'general')
    testUrl.searchParams.set('max', '1')
    testUrl.searchParams.set('lang', 'en')

    const res = await fetch(testUrl.toString(), {
      headers: { 'Accept': 'application/json' },
    })

    const responseText = await res.text()
    let responseData: any = {}
    
    try {
      responseData = JSON.parse(responseText)
    } catch {
      responseData = { raw: responseText }
    }

    if (!res.ok) {
      return NextResponse.json({
        configured: true,
        valid: false,
        error: `GNews API returned ${res.status}`,
        details: responseData,
        envCheck: {
          hasKey: true,
          keyLength: apiKey.length,
          keyPrefix: apiKey.substring(0, 4) + '...',
        },
        suggestion: res.status === 401 
          ? 'Your API key appears to be invalid. Check it at https://gnews.io'
          : res.status === 429
          ? 'Rate limit exceeded. Wait a few minutes and try again.'
          : 'Check the GNews API status or your account limits.'
      }, { status: 200 })
    }

    return NextResponse.json({
      configured: true,
      valid: true,
      message: 'API key is valid and working',
      articlesFound: responseData.articles?.length || 0,
      envCheck: {
        hasKey: true,
        keyLength: apiKey.length,
        keyPrefix: apiKey.substring(0, 4) + '...',
      }
    })
  } catch (error: any) {
    return NextResponse.json({
      configured: true,
      valid: false,
      error: 'Failed to test API key',
      details: error.message,
      envCheck: {
        hasKey: true,
        keyLength: apiKey.length,
        keyPrefix: apiKey.substring(0, 4) + '...',
      }
    }, { status: 500 })
  }
}
