/**
 * KRE Preferences API
 * Manages user preferences for KRE (General domain only)
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { connectDB } from '@/lib/mongodb'
import Settings from '@/models/Settings'

/**
 * GET /api/kre/preferences
 * Get user's KRE preferences
 */
export async function GET() {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    await connectDB()

    const settings = await Settings.findOne({ userId: currentUser.userId })

    // Return KRE preferences with defaults
    const krePreferences = settings?.kre || {
      defaultFocusMode: 'general',
      defaultModel: 'auto',
      citationStyle: 'numeric',
      enableStreaming: true,
      enableRelatedQuestions: true,
      enableMultiHop: true,
      maxResults: 10,
    }

    return NextResponse.json({ preferences: krePreferences })
  } catch (error: any) {
    console.error('[KRE-Preferences] Error getting preferences:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get preferences' },
      { status: 500 }
    )
  }
}

/**
 * PUT /api/kre/preferences
 * Update user's KRE preferences
 */
export async function PUT(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    await connectDB()

    const body = await req.json()
    const {
      defaultFocusMode,
      defaultModel,
      citationStyle,
      enableStreaming,
      enableRelatedQuestions,
      enableMultiHop,
      maxResults,
    } = body

    // Validate focus mode
    const validFocusModes = ['academic', 'technical', 'general', 'concise']
    if (defaultFocusMode && !validFocusModes.includes(defaultFocusMode)) {
      return NextResponse.json(
        { error: `Invalid focus mode. Must be one of: ${validFocusModes.join(', ')}` },
        { status: 400 }
      )
    }

    // Validate model
    const validModels = ['auto', 'gpt-4o', 'gpt-4o-mini', 'gemini-2.0-flash-exp', 'llama-3.3-70b']
    if (defaultModel && !validModels.includes(defaultModel)) {
      return NextResponse.json(
        { error: `Invalid model. Must be one of: ${validModels.join(', ')}` },
        { status: 400 }
      )
    }

    // Validate citation style
    const validCitationStyles = ['numeric', 'author-date', 'inline']
    if (citationStyle && !validCitationStyles.includes(citationStyle)) {
      return NextResponse.json(
        { error: `Invalid citation style. Must be one of: ${validCitationStyles.join(', ')}` },
        { status: 400 }
      )
    }

    // Validate maxResults
    if (maxResults !== undefined) {
      if (typeof maxResults !== 'number' || maxResults < 5 || maxResults > 50) {
        return NextResponse.json(
          { error: 'maxResults must be a number between 5 and 50' },
          { status: 400 }
        )
      }
    }

    // Update or create settings
    const settings = await Settings.findOneAndUpdate(
      { userId: currentUser.userId },
      {
        $set: {
          'kre.defaultFocusMode': defaultFocusMode,
          'kre.defaultModel': defaultModel,
          'kre.citationStyle': citationStyle,
          'kre.enableStreaming': enableStreaming,
          'kre.enableRelatedQuestions': enableRelatedQuestions,
          'kre.enableMultiHop': enableMultiHop,
          'kre.maxResults': maxResults,
        },
      },
      { upsert: true, new: true }
    )

    return NextResponse.json({
      success: true,
      preferences: settings.kre,
    })
  } catch (error: any) {
    console.error('[KRE-Preferences] Error updating preferences:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to update preferences' },
      { status: 500 }
    )
  }
}
