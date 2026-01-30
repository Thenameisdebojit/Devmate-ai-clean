/**
 * Stream Event Types
 */

export type StreamEventType =
  | 'thinking:normalizing'
  | 'thinking:retrieving'
  | 'thinking:web_search'
  | 'thinking:kb_search'
  | 'thinking:workspace_search'
  | 'thinking:image_search'
  | 'thinking:building_context'
  | 'thinking:generating'
  | 'query:normalized'
  | 'retrieval:start'
  | 'retrieval:progress'
  | 'retrieval:complete'
  | 'context:building'
  | 'context:built'
  | 'answer:chunk'
  | 'answer:complete'
  | 'error'
  | 'done'

export interface StreamEvent {
  type: StreamEventType
  data?: any
  error?: string
  timestamp: number
}

export class StreamEventBuilder {
  /**
   * Build stream event
   */
  static build(type: StreamEventType, data?: any, error?: string): StreamEvent {
    return {
      type,
      data,
      error,
      timestamp: Date.now(),
    }
  }

  /**
   * Format event for SSE
   */
  static format(event: StreamEvent): string {
    return `data: ${JSON.stringify(event)}\n\n`
  }
}
