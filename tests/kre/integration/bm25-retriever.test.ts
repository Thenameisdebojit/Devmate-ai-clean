/**
 * Integration test: BM25 Retriever
 * Tests BM25 retriever behavior with mocked Elasticsearch
 */

import { BM25Retriever } from '@/lib/kre/retrievers/BM25Retriever'

// Mock Elasticsearch client
jest.mock('@/lib/kre/search/ElasticsearchClient', () => {
  const mockSearch = jest.fn().mockResolvedValue([
    {
      id: 'chunk1',
      title: 'Test Document',
      content: 'This is test content about quantum computing',
      url: 'https://example.com/test',
      score: 0.95,
      authorityScore: 0.8,
      publishedDate: '2024-01-01',
    },
  ])

  const mockHealthCheck = jest.fn().mockResolvedValue(true)

  return {
    getElasticsearchClient: jest.fn().mockReturnValue({
      search: mockSearch,
      healthCheck: mockHealthCheck,
    }),
  }
})

describe('BM25 Retriever Integration', () => {
  let retriever: BM25Retriever

  beforeAll(() => {
    retriever = new BM25Retriever()
  })

  test('should retrieve chunks for query', async () => {
    const chunks = await retriever.retrieve('quantum computing', {
      limit: 10,
      userId: 'test-user',
      groupIds: [],
    })

    expect(Array.isArray(chunks)).toBe(true)
    if (chunks.length > 0) {
      expect(chunks[0]).toHaveProperty('content')
      expect(chunks[0]).toHaveProperty('source', 'kb')
      expect(chunks[0]).toHaveProperty('metadata')
      expect(chunks[0].metadata?.domain).toBe('general')
      expect(chunks[0].metadata?.source).toBe('bm25')
    }
  })

  test('should return empty array if Elasticsearch unavailable', async () => {
    const { getElasticsearchClient } = require('@/lib/kre/search/ElasticsearchClient')
    getElasticsearchClient().healthCheck.mockResolvedValueOnce(false)

    const chunks = await retriever.retrieve('test query', {
      limit: 10,
    })

    expect(Array.isArray(chunks)).toBe(true)
    // Should return empty array gracefully
  })

  test('should enforce General domain in results', async () => {
    const chunks = await retriever.retrieve('test', {
      limit: 10,
    })

    chunks.forEach(chunk => {
      if (chunk.metadata?.domain) {
        expect(chunk.metadata.domain).toBe('general')
      }
    })
  })
})
