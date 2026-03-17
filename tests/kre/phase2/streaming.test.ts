/**
 * Streaming Tests
 * Tests token-by-token streaming and SSE formatting
 */

import { TokenStreamer } from '@/lib/kre/streaming/TokenStreamer'
import { SSEFormatter } from '@/lib/kre/streaming/SSEFormatter'
import { CitationStreamer } from '@/lib/kre/streaming/CitationStreamer'
import { ContextChunk } from '@/lib/kre/types'

describe('Streaming Tests', () => {
  describe('Token Streamer', () => {
    test('should stream tokens', async () => {
      const tokenStreamer = new TokenStreamer()
      const model = {
        name: 'test-model',
        provider: 'openai' as const,
        model: 'gpt-4o-mini',
        temperature: 0.2,
        maxTokens: 50,
        supportsStructuredOutput: false,
      }

      if (process.env.OPENAI_API_KEY) {
        const tokens: string[] = []
        for await (const event of tokenStreamer.streamGeneration('Say hello', model)) {
          if (event.done) break
          tokens.push(event.token)
        }
        expect(tokens.length).toBeGreaterThan(0)
      } else {
        console.log('OpenAI API key not set, skipping test')
      }
    }, 30000)
  })

  describe('SSE Formatter', () => {
    test('should format events as SSE', () => {
      const event = SSEFormatter.tokenEvent('hello', false)
      const formatted = SSEFormatter.format(event)
      
      expect(formatted).toContain('event: token')
      expect(formatted).toContain('data:')
    })

    test('should format citation events', () => {
      const event = SSEFormatter.citationEvent({ chunk_id: 1, source: 'kb' })
      const formatted = SSEFormatter.format(event)
      
      expect(formatted).toContain('event: citation')
    })
  })

  describe('Citation Streamer', () => {
    test('should extract citations from stream', async () => {
      const chunks: ContextChunk[] = [
        {
          content: 'Test content',
          source: 'kb',
          url: 'https://example.com/1',
          confidence: 0.8,
          modality: 'text',
          metadata: { domain: 'general' },
        },
      ]

      const citationStreamer = new CitationStreamer(chunks)
      
      // Mock token stream with citation
      async function* mockTokenStream() {
        yield { token: 'This is a test [1]', done: false }
        yield { token: ' with citation.', done: false }
        yield { token: '', done: true }
      }

      const citations: any[] = []
      for await (const event of citationStreamer.processStream(mockTokenStream())) {
        if (event.citation) {
          citations.push(event.citation)
        }
        if (event.done) break
      }

      expect(citations.length).toBeGreaterThan(0)
    })
  })
})
