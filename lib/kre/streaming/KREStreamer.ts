/**
 * KRE Streamer
 * Streams KRE search results progressively
 */

import { KREEngine } from '../KREEngine'
import { StreamEvent, StreamEventBuilder, StreamEventType } from './StreamEvents'
import { KREResponse } from '../types'

export class KREStreamer {
  private kreEngine: KREEngine

  constructor() {
    this.kreEngine = new KREEngine()
  }

  /**
   * Stream search results
   */
  async* streamSearch(
    query: string,
    options: {
      userId: string
      groupIds?: string[]
      projectId?: string
    }
  ): AsyncGenerator<StreamEvent, void, unknown> {
    try {
      // 1. Thinking: Normalizing query
      yield StreamEventBuilder.build('thinking:normalizing', {
        query,
      })

      // 2. Query normalized
      yield StreamEventBuilder.build('query:normalized', {
        query,
      })

      // 3. Thinking: Starting retrieval
      yield StreamEventBuilder.build('thinking:retrieving', {
        sources: ['web', 'kb', 'workspace', 'image'],
      })

      // 4. Retrieval started
      yield StreamEventBuilder.build('retrieval:start', {
        sources: ['web', 'kb', 'workspace', 'image'],
      })

      // 5. Thinking: Web search
      yield StreamEventBuilder.build('thinking:web_search', {})

      // 6. Thinking: KB search
      yield StreamEventBuilder.build('thinking:kb_search', {})

      // 7. Thinking: Workspace search
      yield StreamEventBuilder.build('thinking:workspace_search', {})

      // 8. Thinking: Image search
      yield StreamEventBuilder.build('thinking:image_search', {})

      // 9. Execute search (this will use memory and cache)
      const response = await this.kreEngine.search(query, options)

      // 4. Retrieval complete
      yield StreamEventBuilder.build('retrieval:complete', {
        chunks: response.chunks.length,
        sources: response.sources,
      })

      // 10. Thinking: Building context
      yield StreamEventBuilder.build('thinking:building_context', {})

      // 11. Context building
      if (response.context) {
        yield StreamEventBuilder.build('context:building', {
          chunks: response.context.metadata.afterPacking,
        })

        yield StreamEventBuilder.build('context:built', {
          confidence: response.context.confidence,
          tokenCount: response.context.tokenCount,
        })
      }

      // 12. Thinking: Generating answer
      yield StreamEventBuilder.build('thinking:generating', {})

      // 13. Answer chunks (if answer exists)
      if (response.answer) {
        // Stream answer in chunks
        const answerText = response.answer.answer
        const chunkSize = 100 // characters per chunk

        for (let i = 0; i < answerText.length; i += chunkSize) {
          const chunk = answerText.substring(i, i + chunkSize)
          yield StreamEventBuilder.build('answer:chunk', {
            text: chunk,
            index: Math.floor(i / chunkSize),
          })
        }

        // Answer complete
        yield StreamEventBuilder.build('answer:complete', {
          answer: response.answer,
          citations: response.answer.citations.length,
          confidence: response.answer.confidence,
        })
      }

      // 7. Done
      yield StreamEventBuilder.build('done', {
        executionTime: response.executionTime,
        confidence: response.confidence,
      })
    } catch (error: any) {
      yield StreamEventBuilder.build('error', undefined, error.message)
    }
  }

  /**
   * Stream to ReadableStream (for API responses)
   */
  createReadableStream(
    query: string,
    options: {
      userId: string
      groupIds?: string[]
      projectId?: string
    }
  ): ReadableStream<Uint8Array> {
    const encoder = new TextEncoder()

    return new ReadableStream({
      async start(controller) {
        try {
          const streamer = new KREStreamer()

          for await (const event of streamer.streamSearch(query, options)) {
            const formatted = StreamEventBuilder.format(event)
            controller.enqueue(encoder.encode(formatted))
          }

          controller.close()
        } catch (error: any) {
          const errorEvent = StreamEventBuilder.build('error', undefined, error.message)
          const formatted = StreamEventBuilder.format(errorEvent)
          controller.enqueue(encoder.encode(formatted))
          controller.close()
        }
      },
    })
  }
}
