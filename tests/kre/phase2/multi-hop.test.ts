/**
 * Multi-Hop Reasoning Tests
 */

import { QueryDecomposer } from '@/lib/kre/reasoning/QueryDecomposer'
import { SubQueryGenerator } from '@/lib/kre/reasoning/SubQueryGenerator'
import { ContextFuser } from '@/lib/kre/reasoning/ContextFuser'
import { KREEngine } from '@/lib/kre/KREEngine'
import { NormalizedQuery } from '@/lib/kre/types'

describe('Multi-Hop Reasoning Tests', () => {
  let kreEngine: KREEngine
  const testUserId = 'test-user-multihop'
  const testGroupIds: string[] = []

  beforeAll(() => {
    kreEngine = new KREEngine()
  })

  describe('Query Decomposition', () => {
    test('should detect multi-hop queries', () => {
      const decomposer = new QueryDecomposer()
      const normalizedQuery: NormalizedQuery = {
        originalQuery: 'What is the relationship between A and B?',
        intent: 'factual',
        queryType: 'factual',
        keywords: ['relationship'],
        subQueries: [],
        depth: 'basic',
      }

      const isMultiHop = decomposer.isMultiHop(
        'What is the relationship between quantum computing and AI?',
        normalizedQuery
      )
      expect(isMultiHop).toBe(true)
    })

    test('should decompose query into sub-queries', async () => {
      const decomposer = new QueryDecomposer()
      const normalizedQuery: NormalizedQuery = {
        originalQuery: 'Compare A and B',
        intent: 'factual',
        queryType: 'factual',
        keywords: ['compare'],
        subQueries: [],
        depth: 'basic',
      }

      const subQueries = await decomposer.decompose('Compare quantum computing and AI', normalizedQuery)
      expect(subQueries.length).toBeGreaterThan(0)
      expect(subQueries[0].query).toBeDefined()
    })
  })

  describe('Context Fusion', () => {
    test('should fuse contexts from multiple hops', () => {
      const fuser = new ContextFuser()
      const hopResults = new Map()
      
      // Mock hop results
      hopResults.set(1, {
        chunks: [
          {
            content: 'Hop 1 result',
            source: 'kb' as const,
            url: 'https://example.com/1',
            confidence: 0.8,
            modality: 'text' as const,
            metadata: { domain: 'general' },
          },
        ],
        confidence: 0.8,
        context: {
          contextText: 'Hop 1 context',
          citations: [],
          confidence: 0.8,
          tokenCount: 100,
          qualityScore: 0.8,
          sources: { web: 0, kb: 1, workspace: 0, image: 0 },
          metadata: { afterPacking: 1 },
        },
      })

      const subQueries = [{ id: 1, query: 'Query 1' }]
      const fused = fuser.fuse(hopResults, subQueries)

      expect(fused.context).toBeDefined()
      expect(fused.hopChain.length).toBe(1)
    })
  })
})
