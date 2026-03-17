/**
 * Citation Streamer
 * Interleaves citations with token stream
 */

import { TokenEvent } from './TokenStreamer'
import { CitationReference } from '../generation/types'
import { ContextChunk } from '../types'

export interface CitationStreamEvent extends TokenEvent {
  citation?: CitationReference
  citationResolved?: boolean
}

export class CitationStreamer {
  private citationBuffer: string = ''
  private pendingCitations: Map<number, CitationReference> = new Map()

  constructor(private contextChunks: ContextChunk[]) {
    // Pre-build citation map for fast lookup
    contextChunks.forEach((chunk, idx) => {
      const citationId = idx + 1
      this.pendingCitations.set(citationId, {
        chunk_id: citationId,
        source: chunk.source,
        url: chunk.url,
        fileName: chunk.metadata?.fileName,
        page: chunk.metadata?.page,
      })
    })
  }

  /**
   * Process token stream and emit citation events
   */
  async* processStream(
    tokenStream: AsyncGenerator<TokenEvent, void, unknown>
  ): AsyncGenerator<CitationStreamEvent, void, unknown> {
    for await (const event of tokenStream) {
      this.citationBuffer += event.token

      // Check for citation markers like [1], [2], etc.
      const citationMatches = this.citationBuffer.match(/\[(\d+)\]/g) || []
      
      for (const match of citationMatches) {
        const citationId = parseInt(match.replace(/[\[\]]/g, ''))
        const citation = this.pendingCitations.get(citationId)

        if (citation) {
          // Emit citation event
          yield {
            ...event,
            citation,
            citationResolved: true,
          }
          
          // Remove citation marker from buffer to avoid duplicate detection
          this.citationBuffer = this.citationBuffer.replace(match, '')
        }
      }

      // Emit token event (without citation if not found)
      if (!event.done) {
        yield {
          ...event,
          citationResolved: false,
        }
      } else {
        yield event
      }
    }
  }

  /**
   * Extract all citations from a complete text
   */
  extractCitations(text: string): CitationReference[] {
    const citations: CitationReference[] = []
    const citationMatches = text.match(/\[(\d+)\]/g) || []
    const foundIds = new Set<number>()

    for (const match of citationMatches) {
      const citationId = parseInt(match.replace(/[\[\]]/g, ''))
      if (!foundIds.has(citationId)) {
        const citation = this.pendingCitations.get(citationId)
        if (citation) {
          citations.push(citation)
          foundIds.add(citationId)
        }
      }
    }

    return citations
  }
}
