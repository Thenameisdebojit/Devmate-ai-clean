/**
 * SSE Formatter
 * Formats events as Server-Sent Events (SSE)
 */

export interface SSEEvent {
  event: string
  data: any
  id?: string
}

export class SSEFormatter {
  /**
   * Format an event as SSE
   */
  static format(event: SSEEvent): string {
    let sse = ''

    if (event.id) {
      sse += `id: ${event.id}\n`
    }

    sse += `event: ${event.event}\n`
    sse += `data: ${JSON.stringify(event.data)}\n\n`

    return sse
  }

  /**
   * Format multiple events
   */
  static formatBatch(events: SSEEvent[]): string {
    return events.map(event => this.format(event)).join('')
  }

  /**
   * Create a token event
   */
  static tokenEvent(token: string, done: boolean = false): SSEEvent {
    return {
      event: 'token',
      data: { token, done },
    }
  }

  /**
   * Create a citation event
   */
  static citationEvent(citation: any): SSEEvent {
    return {
      event: 'citation',
      data: { citation },
    }
  }

  /**
   * Create an error event
   */
  static errorEvent(error: string): SSEEvent {
    return {
      event: 'error',
      data: { error },
    }
  }

  /**
   * Create a done event
   */
  static doneEvent(metadata?: any): SSEEvent {
    return {
      event: 'done',
      data: { ...metadata },
    }
  }
}
