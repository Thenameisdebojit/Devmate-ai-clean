'use client'

import { useState, useCallback, useRef, useEffect } from 'react'

/**
 * Browser speechSynthesis TTS. speak(text), stop(), isSpeaking.
 */
export function useTTS() {
  const [isSpeaking, setIsSpeaking] = useState(false)
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)

  const stop = useCallback(() => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel()
    }
    setIsSpeaking(false)
    utteranceRef.current = null
  }, [])

  const speak = useCallback(
    (text: string) => {
      if (!text?.trim() || typeof window === 'undefined' || !window.speechSynthesis) return
      stop()
      const u = new SpeechSynthesisUtterance(text.trim())
      u.rate = 0.95
      u.onend = () => setIsSpeaking(false)
      u.onerror = () => setIsSpeaking(false)
      utteranceRef.current = u
      window.speechSynthesis.speak(u)
      setIsSpeaking(true)
    },
    [stop]
  )

  useEffect(() => {
    return () => {
      stop()
    }
  }, [stop])

  return { speak, stop, isSpeaking }
}

/** Strip markdown to plain text for TTS (rough). */
export function stripMarkdownForTTS(md: string): string {
  return md
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\[(\d+)\]/g, '')
    .replace(/#{1,6}\s/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
