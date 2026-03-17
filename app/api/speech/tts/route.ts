/**
 * POST /api/speech/tts
 * Body: JSON { text: string, voice?: string }.
 * Returns audio/mpeg using OpenAI TTS when OPENAI_API_KEY is set.
 */
import { NextRequest, NextResponse } from 'next/server'
import OpenAI from 'openai'

const VALID_VOICES = ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'] as const

export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey?.trim()) {
    return NextResponse.json(
      { error: 'TTS not configured (OPENAI_API_KEY)' },
      { status: 503 }
    )
  }
  try {
    const body = await req.json().catch(() => ({}))
    const text = typeof body?.text === 'string' ? body.text.trim() : ''
    if (!text) {
      return NextResponse.json({ error: 'Missing or empty text' }, { status: 400 })
    }
    const voice = VALID_VOICES.includes(body?.voice) ? body.voice : 'alloy'
    const openai = new OpenAI({ apiKey })
    const speech = await openai.audio.speech.create({
      model: 'tts-1',
      voice,
      input: text.slice(0, 4096),
    })
    const buffer = Buffer.from(await speech.arrayBuffer())
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(buffer.length),
      },
    })
  } catch (error: any) {
    console.error('[Speech TTS] Error:', error)
    return NextResponse.json(
      { error: error?.message || 'TTS failed' },
      { status: 500 }
    )
  }
}
