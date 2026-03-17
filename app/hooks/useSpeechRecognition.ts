'use client'

import { useState, useCallback, useRef, useEffect } from 'react'

declare global {
  interface Window {
    SpeechRecognition?: typeof SpeechRecognition
    webkitSpeechRecognition?: typeof SpeechRecognition
  }
}

const SpeechRecognitionAPI =
  typeof window !== 'undefined'
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : undefined

export interface UseSpeechRecognitionOptions {
  onResult?: (transcript: string, isFinal: boolean) => void
  onError?: (error: string) => void
  lang?: string
}

export interface UseSpeechRecognitionReturn {
  isSupported: boolean
  isListening: boolean
  start: () => void
  stop: () => void
  toggle: () => void
  error: string | null
  clearError: () => void
}

/**
 * Browser SpeechRecognition as primary; no built-in fallback to backend here
 * (caller can record blob and POST to /api/speech/transcribe when isSupported is false or onError).
 */
export function useSpeechRecognition(
  options: UseSpeechRecognitionOptions = {}
): UseSpeechRecognitionReturn {
  const { onResult, onError, lang = 'en-US' } = options
  const [isListening, setIsListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const recognitionRef = useRef<InstanceType<NonNullable<typeof SpeechRecognitionAPI>> | null>(null)

  const clearError = useCallback(() => setError(null), [])

  const stop = useCallback(() => {
    const rec = recognitionRef.current
    if (rec) {
      try {
        rec.stop()
      } catch (_) {}
      recognitionRef.current = null
    }
    setIsListening(false)
  }, [])

  const start = useCallback(() => {
    if (!SpeechRecognitionAPI) {
      setError('Speech recognition not supported in this browser')
      onError?.('Speech recognition not supported')
      return
    }
    stop()
    setError(null)
    const rec = new SpeechRecognitionAPI()
    rec.continuous = true
    rec.interimResults = true
    rec.lang = lang
    rec.onresult = (event: SpeechRecognitionEvent) => {
      let finalTranscript = ''
      let interimTranscript = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        const text = result[0].transcript
        if (result.isFinal) {
          finalTranscript += text
        } else {
          interimTranscript += text
        }
      }
      if (finalTranscript) onResult?.(finalTranscript, true)
      else if (interimTranscript) onResult?.(interimTranscript, false)
    }
    rec.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (event.error === 'aborted') return
      const msg = event.error === 'not-allowed' ? 'Microphone access denied' : event.error
      setError(msg)
      onError?.(msg)
      setIsListening(false)
      recognitionRef.current = null
    }
    rec.onend = () => {
      if (recognitionRef.current === rec) {
        setIsListening(false)
        recognitionRef.current = null
      }
    }
    try {
      rec.start()
      recognitionRef.current = rec
      setIsListening(true)
    } catch (e: any) {
      setError(e?.message || 'Failed to start')
      onError?.(e?.message || 'Failed to start')
    }
  }, [lang, onResult, onError, stop])

  useEffect(() => {
    return () => {
      stop()
    }
  }, [stop])

  const toggle = useCallback(() => {
    if (isListening) stop()
    else start()
  }, [isListening, start, stop])

  return {
    isSupported: !!SpeechRecognitionAPI,
    isListening,
    start,
    stop,
    toggle,
    error,
    clearError,
  }
}

/**
 * Transcribe audio blob via backend Whisper (fallback when browser STT is unavailable or fails).
 */
export async function transcribeAudioBlob(blob: Blob): Promise<string> {
  const formData = new FormData()
  formData.append('audio', blob, 'audio.webm')
  const res = await fetch('/api/speech/transcribe', { method: 'POST', body: formData })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error((data as { error?: string }).error || 'Transcription failed')
  }
  const data = await res.json()
  return (data as { text?: string }).text ?? ''
}
