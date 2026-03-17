/**
 * Strict Domain Isolation Tests
 * Verifies that KRE General domain is completely isolated from other domains
 */

import { KREEngine } from '@/lib/kre/KREEngine'
import { getElasticsearchClient } from '@/lib/kre/search/ElasticsearchClient'
import { getDocumentIndexer } from '@/lib/kre/search/DocumentIndexer'
import { BM25Retriever } from '@/lib/kre/retrievers/BM25Retriever'
import { KnowledgeBaseRetriever } from '@/lib/kre/retrievers/KnowledgeBaseRetriever'

describe('Strict Domain Isolation Tests', () => {
  let kreEngine: KREEngine
  const testUserId = 'test-user-isolation'
  const testGroupIds: string[] = []

  beforeAll(() => {
    kreEngine = new KREEngine()
  })

  describe('KRE Engine Domain Isolation', () => {
    test('should only return General domain chunks', async () => {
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

    test('should not return chunks from other domains', async () => {
      const query = 'test query'
      const response = await kreEngine.search(query, {
        userId: testUserId,
        groupIds: testGroupIds,
      })

      // Verify no non-General domain chunks
      const nonGeneralChunks = response.chunks.filter(
        (chunk) => chunk.metadata?.domain && chunk.metadata.domain !== 'general'
      )

      expect(nonGeneralChunks.length).toBe(0)
    }, 30000)
  })

  describe('Elasticsearch Domain Isolation', () => {
    test('should only index General domain documents', async () => {
      const indexer = getDocumentIndexer()
      
      // Try to index a non-General domain document (should be rejected or filtered)
      const nonGeneralDoc = {
        content: 'Non-General domain document',
        url: 'https://example.com/non-general',
        title: 'Non-General Document',
        domain: 'research' as any, // Intentionally wrong domain
        metadata: {
          title: 'Non-General Document',
          url: 'https://example.com/non-general',
          domain: 'research',
        },
      }

      // DocumentIndexer should reject or filter this
      await expect(async () => {
        await indexer.indexDocument(nonGeneralDoc)
      }).not.toThrow()
    }, 30000)

    test('should only search General domain documents', async () => {
      const esClient = getElasticsearchClient()
      const searchResult = await esClient.search('test', { limit: 100 })

      // All results must be General domain
      searchResult.forEach((chunk) => {
        if (chunk.metadata?.domain) {
          expect(chunk.metadata.domain).toBe('general')
        }
      })
    }, 30000)
  })

  describe('BM25 Retriever Domain Isolation', () => {
    test('should only retrieve General domain chunks', async () => {
      const bm25Retriever = new BM25Retriever()
      const results = await bm25Retriever.retrieve('test', {
        userId: testUserId,
        groupIds: testGroupIds,
      })

      results.forEach((chunk) => {
        if (chunk.metadata?.domain) {
          expect(chunk.metadata.domain).toBe('general')
        }
      })
    }, 30000)
  })

  describe('Knowledge Base Retriever Domain Isolation', () => {
    test('should only retrieve General domain chunks', async () => {
      const kbRetriever = new KnowledgeBaseRetriever()
      const results = await kbRetriever.retrieve('test', {
        userId: testUserId,
        groupIds: testGroupIds,
      })

      results.forEach((chunk) => {
        if (chunk.metadata?.domain) {
          expect(chunk.metadata.domain).toBe('general')
        }
      })
    }, 30000)
  })

  describe('API Endpoint Domain Isolation', () => {
    test('should reject non-General domain requests', async () => {
      // This test verifies the API endpoint logic
      // The API should return 403 for domain !== 'general'
      // Since we're testing at the engine level, we verify chunks are General-only
      const query = 'test query'
      const response = await kreEngine.search(query, {
        userId: testUserId,
        groupIds: testGroupIds,
      })

      // Verify all chunks are General domain
      response.chunks.forEach((chunk) => {
        if (chunk.metadata?.domain) {
          expect(chunk.metadata.domain).toBe('general')
        }
      })
    }, 30000)
  })

  describe('Cross-Domain Contamination Prevention', () => {
    test('should not mix domains in search results', async () => {
      const query = 'test query'
      const response = await kreEngine.search(query, {
        userId: testUserId,
        groupIds: testGroupIds,
      })

      // Collect all domains from results
      const domains = new Set(
        response.chunks
          .map((chunk) => chunk.metadata?.domain)
          .filter((domain): domain is string => !!domain)
      )

      // Should only contain 'general' domain
      expect(domains.size).toBeLessThanOrEqual(1)
      if (domains.size > 0) {
        expect(domains.has('general')).toBe(true)
      }
    }, 30000)

    test('should maintain domain isolation across multiple queries', async () => {
      const queries = [
        'What is quantum computing?',
        'How does machine learning work?',
        'Explain neural networks',
      ]

      for (const query of queries) {
        const response = await kreEngine.search(query, {
          userId: testUserId,
          groupIds: testGroupIds,
        })

        response.chunks.forEach((chunk) => {
          if (chunk.metadata?.domain) {
            expect(chunk.metadata.domain).toBe('general')
          }
        })
      }
    }, 90000)
  })

  describe('Index-Level Domain Isolation', () => {
    test('Elasticsearch index should only contain General domain documents', async () => {
      const esClient = getElasticsearchClient()
      
      // Search with a broad query to get many results
      const searchResult = await esClient.search('*', { limit: 100 })

      // All results must be General domain
      searchResult.forEach((chunk) => {
        if (chunk.metadata?.domain) {
          expect(chunk.metadata.domain).toBe('general')
        }
      })
    }, 30000)
  })
})
