/**
 * Phase 2 Integration Tests
 * Tests all Phase 2 features: vLLM, streaming, multi-pass, multi-hop
 */

import { KREEngine } from '@/lib/kre/KREEngine'
import { getVLLMClient } from '@/lib/kre/inference/VLLMClient'
import { TokenStreamer } from '@/lib/kre/streaming/TokenStreamer'
import { MultiPassGenerator } from '@/lib/kre/validation/MultiPassGenerator'
import { QueryDecomposer } from '@/lib/kre/reasoning/QueryDecomposer'

describe('Phase 2 Integration Tests', () => {
  let kreEngine: KREEngine
  const testUserId = 'test-user-phase2'
  const testGroupIds: string[] = []

  beforeAll(() => {
    kreEngine = new KREEngine()
  })

  describe('vLLM Integration', () => {
    test('should check vLLM health', async () => {
      const { VLLMClient } = await import('@/lib/kre/inference/VLLMClient')
      if (VLLMClient.isEnabled()) {
        const vllmClient = getVLLMClient()
        const isHealthy = await vllmClient.healthCheck()
        expect(typeof isHealthy).toBe('boolean')
      } else {
        console.log('vLLM not enabled, skipping test')
      }
    }, 10000)

    test('should generate text with vLLM if enabled', async () => {
      const { VLLMClient } = await import('@/lib/kre/inference/VLLMClient')
      if (VLLMClient.isEnabled()) {
        const vllmClient = getVLLMClient()
        const text = await vllmClient.generate('What is AI?', {
          temperature: 0.2,
          maxTokens: 100,
        })
        expect(text).toBeDefined()
        expect(text.length).toBeGreaterThan(0)
      } else {
        console.log('vLLM not enabled, skipping test')
      }
    }, 30000)
  })

  describe('Token-by-Token Streaming', () => {
    test('should stream tokens from model', async () => {
      const tokenStreamer = new TokenStreamer()
      const model = {
        name: 'test-model',
        provider: 'openai' as const,
        model: 'gpt-4o-mini',
        temperature: 0.2,
        maxTokens: 100,
        supportsStructuredOutput: false,
      }

      if (process.env.OPENAI_API_KEY) {
        const tokens: string[] = []
        for await (const event of tokenStreamer.streamGeneration('What is AI?', model)) {
          if (event.done) break
          tokens.push(event.token)
        }
        expect(tokens.length).toBeGreaterThan(0)
      } else {
        console.log('OpenAI API key not set, skipping streaming test')
      }
    }, 30000)
  })

  describe('Multi-Pass Generation', () => {
    test('should generate multiple variants', async () => {
      const multiPassGenerator = new MultiPassGenerator()
      const input = {
        question: 'What is quantum computing?',
        context: [
          {
            id: 1,
            text: 'Quantum computing uses quantum mechanics',
            source: 'kb',
          },
        ],
        queryType: 'factual' as const,
      }

      const context = {
        contextText: 'Quantum computing uses quantum mechanics',
        citations: [],
        confidence: 0.8,
        tokenCount: 100,
        qualityScore: 0.8,
        sources: { web: 0, kb: 1, workspace: 0, image: 0 },
        metadata: { afterPacking: 1 },
      }

      const normalizedQuery = {
        originalQuery: 'What is quantum computing?',
        intent: 'factual' as const,
        queryType: 'factual' as const,
        keywords: ['quantum', 'computing'],
        subQueries: [],
        depth: 'basic' as const,
      }

      const model = {
        name: 'test-model',
        provider: 'openai' as const,
        model: 'gpt-4o-mini',
        temperature: 0.2,
        maxTokens: 200,
        supportsStructuredOutput: false,
      }

      if (process.env.OPENAI_API_KEY) {
        const answer = await multiPassGenerator.generate(
          'What is quantum computing?',
          context,
          normalizedQuery,
          input,
          model
        )
        expect(answer).toBeDefined()
        expect(answer.answer).toBeDefined()
      } else {
        console.log('OpenAI API key not set, skipping multi-pass test')
      }
    }, 60000)
  })

  describe('Multi-Hop Reasoning', () => {
    test('should detect multi-hop queries', () => {
      const decomposer = new QueryDecomposer()
      const normalizedQuery = {
        originalQuery: 'What is the relationship between A and B?',
        intent: 'factual' as const,
        queryType: 'factual' as const,
        keywords: ['relationship'],
        subQueries: [],
        depth: 'basic' as const,
      }

      const isMultiHop = decomposer.isMultiHop(
        'What is the relationship between quantum computing and AI?',
        normalizedQuery
      )
      expect(isMultiHop).toBe(true)
    })

    test('should decompose multi-hop query', async () => {
      const decomposer = new QueryDecomposer()
      const normalizedQuery = {
        originalQuery: 'Compare A and B',
        intent: 'factual' as const,
        queryType: 'factual' as const,
        keywords: ['compare'],
        subQueries: [],
        depth: 'basic' as const,
      }

      const subQueries = await decomposer.decompose('Compare quantum computing and AI', normalizedQuery)
      expect(subQueries.length).toBeGreaterThan(0)
    })
  })

  describe('Domain Isolation', () => {
    test('should enforce General domain for all Phase 2 features', async () => {
      const query = 'test query'
      const response = await kreEngine.search(query, {
        userId: testUserId,
        groupIds: testGroupIds,
      })

      // All chunks must be General domain
      response.chunks.forEach((chunk) => {
        if (chunk.metadata?.domain) {
          expect(chunk.metadata.domain).toBe('general')
        }
      })
    }, 30000)
  })
})
