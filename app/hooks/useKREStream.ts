/**
 * React Hook for KRE SSE Streaming
 * Handles Server-Sent Events streaming for KRE search
 */

import { useState, useEffect, useCallback, useRef } from 'react'

export interface KREStreamEvent {
  type: string
  data: any
}

export interface KREStreamState {
  isStreaming: boolean
  events: KREStreamEvent[]
  answer: string
  citations: Array<{
    chunk_id: number
    source: string
    url?: string
    fileName?: string
  }>
  confidence: number
  relatedQuestions: string[]
  error: string | null
}

export interface KREStreamOptions {
  query: string
  conversationId?: string
  projectId?: string
  focusMode?: string
  thinkingEnabled?: boolean
  onEvent?: (event: KREStreamEvent) => void
  onComplete?: (state: KREStreamState) => void
  onError?: (error: Error) => void
}

export function useKREStream() {
  const [state, setState] = useState<KREStreamState>({
    isStreaming: false,
    events: [],
    answer: '',
    citations: [],
    confidence: 0,
    relatedQuestions: [],
    error: null,
  })

  const eventSourceRef = useRef<EventSource | null>(null)

  const stream = useCallback((options: KREStreamOptions) => {
    // Reset state
    setState({
      isStreaming: true,
      events: [],
      answer: '',
      citations: [],
      confidence: 0,
      relatedQuestions: [],
      error: null,
    })

    // Build query parameters
    const params = new URLSearchParams({
      query: options.query,
    })
    if (options.conversationId) {
      params.append('conversationId', options.conversationId)
    }
    if (options.projectId) {
      params.append('projectId', options.projectId)
    }
    if (options.focusMode) {
      params.append('focusMode', options.focusMode)
    }
    if (options.thinkingEnabled) {
      params.append('thinkingEnabled', 'true')
    }
    params.append('domain', 'general') // KRE is General domain only

    // Create EventSource
    const eventSource = new EventSource(`/api/kre/search/stream?${params.toString()}`)
    eventSourceRef.current = eventSource

    let currentAnswer = ''
    let currentCitations: any[] = []
    let currentConfidence = 0
    let currentRelatedQuestions: string[] = []

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        const streamEvent: KREStreamEvent = {
          type: event.type || 'message',
          data,
        }

        // Update state based on event type
        switch (data.type || event.type) {
          case 'token':
            // Token-by-token streaming
            if (data.token) {
              currentAnswer += data.token
              setState((prev) => ({
                ...prev,
                answer: currentAnswer,
              }))
            }
            break

          case 'citation':
            // Citation update
            if (data.citation) {
              currentCitations.push(data.citation)
              setState((prev) => ({
                ...prev,
                citations: [...currentCitations],
              }))
            }
            break

          case 'confidence':
            // Confidence update
            if (typeof data.confidence === 'number') {
              currentConfidence = data.confidence
              setState((prev) => ({
                ...prev,
                confidence: currentConfidence,
              }))
            }
            break

          case 'related_questions':
            // Related questions
            if (Array.isArray(data.questions)) {
              currentRelatedQuestions = data.questions
              setState((prev) => ({
                ...prev,
                relatedQuestions: currentRelatedQuestions,
              }))
            }
            break

          case 'done':
            // Stream complete
            setState((prev) => ({
              ...prev,
              isStreaming: false,
            }))
            eventSource.close()
            if (options.onComplete) {
              options.onComplete({
                isStreaming: false,
                events: [...state.events, streamEvent],
                answer: currentAnswer,
                citations: currentCitations,
                confidence: currentConfidence,
                relatedQuestions: currentRelatedQuestions,
                error: null,
              })
            }
            break

          case 'error':
            // Error occurred
            const error = new Error(data.message || 'Streaming error')
            setState((prev) => ({
              ...prev,
              isStreaming: false,
              error: error.message,
            }))
            eventSource.close()
            if (options.onError) {
              options.onError(error)
            }
            break
        }

        // Call custom event handler
        if (options.onEvent) {
          options.onEvent(streamEvent)
        }

        // Update events list
        setState((prev) => ({
          ...prev,
          events: [...prev.events, streamEvent],
        }))
      } catch (error: any) {
        console.error('[useKREStream] Error parsing event:', error)
      }
    }

    eventSource.onerror = (error) => {
      console.error('[useKREStream] EventSource error:', error)
      setState((prev) => ({
        ...prev,
        isStreaming: false,
        error: 'Streaming connection error',
      }))
      eventSource.close()
      if (options.onError) {
        options.onError(new Error('Streaming connection error'))
      }
    }
  }, [state.events])

  const stop = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close()
      eventSourceRef.current = null
      setState((prev) => ({
        ...prev,
        isStreaming: false,
      }))
    }
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close()
      }
    }
  }, [])

  return {
    ...state,
    stream,
    stop,
  }
}
