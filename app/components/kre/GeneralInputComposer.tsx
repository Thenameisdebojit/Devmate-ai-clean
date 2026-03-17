'use client'

import { useState, KeyboardEvent, useEffect, useRef } from 'react'
import GeneralModeTabs, { GeneralAnswerMode } from './GeneralModeTabs'
import KREModelSelector from './KREModelSelector'
import GeneralConnectorsMenu from './GeneralConnectorsMenu'
import AttachmentChips from './AttachmentChips'
import { SearchScope } from './SearchScopeSelector'
import { useSpeechRecognition, transcribeAudioBlob } from '@/app/hooks/useSpeechRecognition'
import { toast } from 'react-hot-toast'

interface GeneralInputComposerProps {
  onSearch: (query: string, scope: SearchScope) => void
  onModeChange: (mode: GeneralAnswerMode) => void
  activeMode: GeneralAnswerMode | null
  isLoading?: boolean
  initialQuery?: string
  initialScope?: SearchScope
  onFilesProcessed?: (files: Array<{ name: string; type: string; content: string }>) => void
  showModeTabs?: boolean
}

export default function GeneralInputComposer({
  onSearch,
  onModeChange,
  activeMode,
  isLoading = false,
  initialQuery = '',
  initialScope = 'all',
  onFilesProcessed,
  showModeTabs = true,
}: GeneralInputComposerProps) {
  const [query, setQuery] = useState(initialQuery)
  const [scope, setScope] = useState<SearchScope>(initialScope)
  const [attachedFiles, setAttachedFiles] = useState<Array<{ name: string; type: string; content: string; size?: number }>>([])
  const [recordingFallback, setRecordingFallback] = useState(false)
  const [voiceModeRecording, setVoiceModeRecording] = useState(false)
  const recordingChunksRef = useRef<Blob[]>([])
  const voiceModeChunksRef = useRef<Blob[]>([])
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const voiceModeRecorderRef = useRef<MediaRecorder | null>(null)
  const dictationFinalRef = useRef('')

  const onDictationResult = (transcript: string, isFinal: boolean) => {
    if (isFinal) {
      const base = dictationFinalRef.current
      const sep = base && !/[\s.]$/.test(base) ? ' ' : ''
      const next = base + sep + transcript
      dictationFinalRef.current = next
      setQuery(next)
    } else {
      const base = dictationFinalRef.current
      const sep = base && !/[\s.]$/.test(base) ? ' ' : ''
      setQuery(base + sep + transcript)
    }
  }
  const {
    isSupported: isDictationSupported,
    isListening: isDictating,
    start: startDictation,
    stop: stopDictation,
    toggle: toggleDictation,
    clearError: clearDictationError,
  } = useSpeechRecognition({
    onResult: onDictationResult,
    onError: (msg) => toast.error(msg),
  })

  const handleDictationToggle = async () => {
    clearDictationError()
    if (isDictationSupported) {
      if (isDictating) stopDictation()
      else {
        dictationFinalRef.current = query
        startDictation()
      }
      return
    }
    // Fallback: record and send to backend Whisper
    if (recordingFallback) {
      const mr = mediaRecorderRef.current
      if (mr && mr.state !== 'inactive') {
        mr.stop()
      }
      mediaRecorderRef.current = null
      setRecordingFallback(false)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream)
      recordingChunksRef.current = []
      mr.ondataavailable = (e) => {
        if (e.data.size) recordingChunksRef.current.push(e.data)
      }
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const chunks = recordingChunksRef.current
        if (chunks.length === 0) return
        const blob = new Blob(chunks, { type: 'audio/webm' })
        try {
          toast.loading('Transcribing...', { id: 'dictation-fallback' })
          const text = await transcribeAudioBlob(blob)
          toast.dismiss('dictation-fallback')
          if (text) setQuery((q) => (q ? q + ' ' + text : text))
          else toast.error('No speech detected', { id: 'dictation-fallback' })
        } catch (err: any) {
          toast.dismiss('dictation-fallback')
          toast.error(err?.message || 'Transcription failed', { id: 'dictation-fallback' })
        }
      }
      mr.start()
      mediaRecorderRef.current = mr
      setRecordingFallback(true)
    } catch (err: any) {
      toast.error(err?.message || 'Microphone access denied')
    }
  }

  const handleVoiceModeToggle = async () => {
    if (voiceModeRecording) {
      const mr = voiceModeRecorderRef.current
      if (mr && mr.state !== 'inactive') mr.stop()
      voiceModeRecorderRef.current = null
      setVoiceModeRecording(false)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream)
      voiceModeChunksRef.current = []
      mr.ondataavailable = (e) => {
        if (e.data.size) voiceModeChunksRef.current.push(e.data)
      }
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const chunks = voiceModeChunksRef.current
        if (chunks.length === 0) return
        const blob = new Blob(chunks, { type: 'audio/webm' })
        try {
          toast.loading('Transcribing...', { id: 'voice-mode' })
          const text = await transcribeAudioBlob(blob)
          toast.dismiss('voice-mode')
          if (text?.trim()) {
            setQuery(text.trim())
            onSearch(text.trim(), scope)
          } else {
            toast.error('No speech detected', { id: 'voice-mode' })
          }
        } catch (err: any) {
          toast.dismiss('voice-mode')
          toast.error(err?.message || 'Transcription failed', { id: 'voice-mode' })
        }
      }
      mr.start()
      voiceModeRecorderRef.current = mr
      setVoiceModeRecording(true)
    } catch (err: any) {
      toast.error(err?.message || 'Microphone access denied')
    }
  }

  // Sync with parent query/scope changes
  useEffect(() => {
    setQuery(initialQuery)
  }, [initialQuery])

  useEffect(() => {
    setScope(initialScope)
  }, [initialScope])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (query.trim() && !isLoading) {
      onSearch(query.trim(), scope)
      setAttachedFiles([]) // Clear files after search
    }
  }

  const handleKeyPress = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter to submit, Shift+Enter for new line
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit(e as any)
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Ctrl+U or Cmd+U: Open file upload
    if ((e.ctrlKey || e.metaKey) && e.key === 'u') {
      e.preventDefault()
      // Trigger file upload - this would need to be connected to GeneralConnectorsMenu
    }
    // Ctrl+Shift+V or Cmd+Shift+V: Toggle dictation
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'V') {
      e.preventDefault()
      if (isDictationSupported) handleDictationToggle()
    }
  }

  const handleIndexed = (info: { name: string; type: string }) => {
    setAttachedFiles((prev) => {
      const deduped = prev.filter((f) => f.name !== info.name || f.type !== info.type)
      return [
        {
          name: info.name,
          type: info.type,
          content: '',
          size: undefined,
        },
        ...deduped,
      ]
    })
  }

  return (
    <div className="w-full max-w-[720px] mx-auto px-3 sm:px-4 md:px-6 lg:px-6">
      {/* Main Input Field - Perplexity style (no layoutId for vertical-only transition).
          Inner boundary is divided horizontally: top text area, bottom controls row (icons). */}
      <form onSubmit={handleSubmit} className="relative">
        <div className="relative flex flex-col bg-white dark:bg-[#1F2121] rounded-2xl shadow-sm px-4 py-3 border-t border-gray-200/70 dark:border-gray-700/70 focus-within:ring-0 focus-within:outline-none">
          {/* File Attachment Chips */}
          {attachedFiles.length > 0 && (
            <div className="w-full mb-3">
              <AttachmentChips 
                files={attachedFiles} 
                onRemove={(index) => {
                  const newFiles = attachedFiles.filter((_, i) => i !== index)
                  setAttachedFiles(newFiles)
                  onFilesProcessed?.(newFiles)
                }} 
              />
            </div>
          )}
          
          {/* Top section: textarea spanning full width, slightly taller */}
          <textarea
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyPress={handleKeyPress}
            onKeyDown={handleKeyDown}
            aria-label="Search input"
            aria-describedby="search-hint"
            placeholder={attachedFiles.length > 0 ? "What would you like to know about this file?" : "Ask a follow-up"}
            disabled={isLoading}
            rows={2}
            className="w-full px-2 py-2 text-sm bg-transparent border-0 focus:outline-none focus:ring-0 focus:shadow-none focus-visible:ring-0 focus-visible:shadow-none disabled:opacity-50 disabled:cursor-not-allowed resize-none min-h-[72px] max-h-[260px] overflow-y-auto leading-[1.5] placeholder:text-[rgba(98,108,113,0.6)] text-gray-900 dark:text-white"
            style={{ height: 'auto' }}
            onInput={(e) => {
              const target = e.target as HTMLTextAreaElement
              target.style.height = 'auto'
              target.style.height = `${Math.min(target.scrollHeight, 220)}px`
            }}
          />
          
          {/* Bottom row: attach on the left, voice/model/send on the right */}
          <div className="mt-2 flex items-center justify-between gap-3">
            {/* Left Accessories: Attach Button */}
            <div className="flex-shrink-0">
              <GeneralConnectorsMenu 
                onFilesProcessed={(files) => {
                  setAttachedFiles(files.map(f => ({ ...f, size: f.content?.length })))
                  onFilesProcessed?.(files)
                }} 
                isInsideInput={true}
                positionMenuByViewport={true}
                onIndexed={(info) => handleIndexed({ name: info.name, type: info.type })}
              />
            </div>

            {/* Right Accessories: Model → Mic → Send/Voice (Perplexity order) */}
            <div className="flex items-center gap-2">
              {/* Model selector (left of mic) */}
              <KREModelSelector isInsideInput={true} />

              {/* Dictation mic (browser STT or record → Whisper fallback) */}
              <button
                type="button"
                onClick={handleDictationToggle}
                className={`w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-lg transition-all duration-150 ${
                  isDictating || recordingFallback
                    ? 'bg-red-500/20 text-red-600 dark:text-red-400 ring-2 ring-red-400/50'
                    : 'bg-transparent hover:bg-[rgba(94,82,64,0.08)] dark:hover:bg-[rgba(255,255,255,0.08)] text-[rgba(98,108,113,0.6)] dark:text-[rgba(255,255,255,0.6)] hover:text-gray-900 dark:hover:text-gray-200'
                }`}
                aria-label={isDictating || recordingFallback ? 'Stop voice input' : 'Start voice input (Ctrl+Shift+V)'}
                title={isDictating || recordingFallback ? 'Stop' : 'Dictation (Ctrl+Shift+V)'}
              >
                <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                </svg>
              </button>

              {/* When empty: teal voice mode (record → transcribe → auto-send); when typed: send */}
              {!query.trim() ? (
                <button
                  type="button"
                  onClick={handleVoiceModeToggle}
                  disabled={isLoading}
                  className={`w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center rounded-[10px] text-white hover:-translate-y-[1px] shadow-[0_2px_8px_rgba(33,128,141,0.2)] transition-all duration-200 flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
                    voiceModeRecording
                      ? 'bg-red-500 hover:bg-red-600 hover:shadow-[0_4px_12px_rgba(239,68,68,0.3)]'
                      : 'bg-[#21808d] hover:bg-[#1D747F] hover:shadow-[0_4px_12px_rgba(33,128,141,0.3)]'
                  }`}
                  aria-label={voiceModeRecording ? 'Stop and send' : 'Voice mode'}
                  title={voiceModeRecording ? 'Stop and send' : 'Voice mode: record then send'}
                >
                  {voiceModeRecording ? (
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                      <rect x="6" y="6" width="12" height="12" rx="2" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                      <rect x="4" y="8" width="3" height="8" rx="1.5" />
                      <rect x="10.5" y="4" width="3" height="16" rx="1.5" />
                      <rect x="17" y="10" width="3" height="4" rx="1.5" />
                    </svg>
                  )}
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center text-white bg-[#21808d] rounded-[10px] hover:bg-[#1D747F] hover:-translate-y-[1px] hover:shadow-[0_4px_12px_rgba(33,128,141,0.3)] shadow-[0_2px_8px_rgba(33,128,141,0.2)] transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
                  aria-label="Send message (Enter)"
                  title="Send message (Enter)"
                >
                  {isLoading ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v14m0-14l-4 4m4-4 4 4" />
                    </svg>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

      </form>

      {/* Mode Tabs - only in hero/welcome state; hidden after user sends in this session */}
      {showModeTabs && (
        <div className="mt-3">
          <GeneralModeTabs mode={activeMode} onChange={onModeChange} />
        </div>
      )}
    </div>
  )
}
