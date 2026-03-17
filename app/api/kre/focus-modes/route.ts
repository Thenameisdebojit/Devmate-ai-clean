/**
 * KRE Focus Modes API
 * Get available focus modes for General domain
 */

import { NextRequest, NextResponse } from 'next/server'
import { FocusModeManager } from '@/lib/kre/focus/FocusMode'
import { withKreRateLimit } from '@/lib/kre/rateLimit/withKreRateLimit'

const focusModeManager = new FocusModeManager()

/**
 * GET /api/kre/focus-modes
 * Get all available focus modes
 */
export const GET = withKreRateLimit(async (req: NextRequest) => {
  try {
    const modes = focusModeManager.getAllModes()

    return NextResponse.json({
      success: true,
      modes: modes.map(mode => ({
        mode: mode.mode,
        description: mode.description,
        depth: mode.depth,
        citationStyle: mode.citationStyle,
      })),
    })
  } catch (error: any) {
    console.error('[KRE-FocusModes] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get focus modes' },
      { status: 500 }
    )
  }
})
