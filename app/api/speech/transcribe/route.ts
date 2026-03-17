/**
 * POST /api/speech/transcribe
 * Accepts multipart/form-data with "audio" blob.
 * Uses OpenAI Whisper when OPENAI_API_KEY is set. Returns { text }.
 */
import { NextRequest, NextResponse } from 'next/server'
import OpenAI from 'openai'

export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey?.trim()) {
    return NextResponse.json(
      { error: 'Transcription not configured (OPENAI_API_KEY)' },
      { status: 503 }
    )
  }
  try {
    const formData = await req.formData()
    const audio = formData.get('audio') as Blob | File | null
    if (!audio || !(audio instanceof Blob)) {
      return NextResponse.json({ error: 'No audio file provided' }, { status: 400 })
    }
    const openai = new OpenAI({ apiKey })
    const file = new File([audio], 'audio.webm', { type: audio.type || 'audio/webm' })
    const transcription = await openai.audio.transcriptions.create({
      file,
      model: 'whisper-1',
      language: undefined, // auto-detect
    })
    const text = transcription.text?.trim() ?? ''
    return NextResponse.json({ text })
  } catch (error: any) {
    console.error('[Speech Transcribe] Error:', error)
    const message = error?.message || 'Transcription failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
