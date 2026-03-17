/**
 * KRE Streamer
 * Streams KRE search results progressively with token-by-token generation
 */

import { KREEngine } from '../KREEngine'
import { StreamEvent, StreamEventBuilder, StreamEventType } from './StreamEvents'
import { KREResponse } from '../types'
import { TokenStreamer } from './TokenStreamer'
import { CitationStreamer } from './CitationStreamer'
import { GroundedGenerator } from '../generation/GroundedGenerator'
import { ModelOrchestrator } from '../inference/ModelOrchestrator'
import { QueryNormalizer } from '../QueryNormalizer'
import { ContextBuilder } from '../context/ContextBuilder'

export class KREStreamer {
  private kreEngine: KREEngine
  private tokenStreamer: TokenStreamer
  private modelOrchestrator: ModelOrchestrator
  private queryNormalizer: QueryNormalizer
  private contextBuilder: ContextBuilder
  private groundedGenerator: GroundedGenerator

  constructor() {
    this.kreEngine = new KREEngine()
    this.tokenStreamer = new TokenStreamer()
    this.modelOrchestrator = new ModelOrchestrator()
    this.queryNormalizer = new QueryNormalizer()
    this.contextBuilder = new ContextBuilder()
    this.groundedGenerator = new GroundedGenerator()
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
      conversationId?: string
      thinkingEnabled?: boolean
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

  /**
   * Stream search with token-by-token generation
   */
  async* streamSearchTokenByToken(
    query: string,
    options: {
      userId: string
      groupIds?: string[]
      projectId?: string
      conversationId?: string
      thinkingEnabled?: boolean
    }
  ): AsyncGenerator<StreamEvent, void, unknown> {
    try {
      // 1. Normalize query
      yield StreamEventBuilder.build('thinking:normalizing', { query })
      const normalizedQuery = await this.queryNormalizer.normalize(query)
      yield StreamEventBuilder.build('query:normalized', { query: normalizedQuery.originalQuery })

      // 2. Retrieve context
      yield StreamEventBuilder.build('thinking:retrieving', {
        sources: ['web', 'kb', 'workspace', 'image'],
      })
      const response = await this.kreEngine.search(query, options)
      yield StreamEventBuilder.build('retrieval:complete', {
        chunks: response.chunks.length,
        sources: response.sources,
      })

      // 3. Build context
      if (response.context) {
        yield StreamEventBuilder.build('context:built', {
          confidence: response.context.confidence,
          tokenCount: response.context.tokenCount,
        })
      }

      // 4. Generate answer with token-by-token streaming
      yield StreamEventBuilder.build('thinking:generating', {})

      if (response.context && response.chunks.length > 0) {
        // Build prompt for generation
        const input = {
          question: query,
          context: response.chunks.slice(0, 10).map((chunk, idx) => ({
            id: idx + 1,
            text: chunk.content,
            source: chunk.source,
            url: chunk.url,
            fileName: chunk.metadata?.fileName,
            page: chunk.metadata?.page,
          })),
          queryType: normalizedQuery.queryType,
        }

        // Select model (use reasoning model when Thinking is enabled)
        const model = await this.modelOrchestrator.selectModel(input, normalizedQuery, {
          thinkingEnabled: options.thinkingEnabled,
        })

        // Build prompt
        const { PromptContractBuilder } = await import('../generation/PromptContract')
        const promptBuilder = new PromptContractBuilder()
        const prompt = promptBuilder.build(input, response.context)

        // Stream tokens
        const tokenStream = this.tokenStreamer.streamGeneration(
          `${prompt.systemPrompt}\n\n${prompt.userPrompt}`,
          model
        )

        // Process with citation streaming
        const citationStreamer = new CitationStreamer(response.chunks)
        const citationStream = citationStreamer.processStream(tokenStream)

        let fullAnswer = ''
        for await (const event of citationStream) {
          if (event.done) {
            break
          }

          fullAnswer += event.token

          // Emit token event
          yield StreamEventBuilder.build('answer:token', {
            token: event.token,
            citation: event.citation,
          })

          // Emit citation event if citation was resolved
          if (event.citation && event.citationResolved) {
            yield StreamEventBuilder.build('citation', {
              citation: event.citation,
            })
          }
        }

        // Extract all citations from final answer
        const allCitations = citationStreamer.extractCitations(fullAnswer)

        // Answer complete
        yield StreamEventBuilder.build('answer:complete', {
          answer: fullAnswer,
          citations: allCitations.length,
          confidence: 0.8, // Default confidence for streaming
        })
      } else {
        // No context, return empty answer
        yield StreamEventBuilder.build('answer:complete', {
          answer: 'No relevant sources found.',
          citations: 0,
          confidence: 0.0,
        })
      }

      // Done
      yield StreamEventBuilder.build('done', {
        executionTime: response.executionTime,
        confidence: response.confidence,
      })
    } catch (error: any) {
      yield StreamEventBuilder.build('error', undefined, error.message)
    }
  }
}
