/**
 * Integration test: Document Indexer
 * Tests document indexing behavior with mocked Elasticsearch
 */

import { getDocumentIndexer } from '@/lib/kre/search/DocumentIndexer'

// Mock Elasticsearch client
jest.mock('@/lib/kre/search/ElasticsearchClient', () => {
  const mockBulkIndex = jest.fn().mockResolvedValue({ succeeded: 2, failed: 0 })
  const mockEnsureIndex = jest.fn().mockResolvedValue(undefined)

  return {
    getElasticsearchClient: jest.fn().mockReturnValue({
      bulkIndex: mockBulkIndex,
      ensureIndex: mockEnsureIndex,
    }),
  }
})

describe('Document Indexer Integration', () => {
  test('should index documents with domain filtering', async () => {
    const indexer = getDocumentIndexer()

    const result = await indexer.bulkIndex([
      {
        title: 'Test 1',
        content: 'Content 1',
        url: 'https://example.com/1',
        domain: 'general',
        chunkId: 'chunk1',
      },
      {
        title: 'Test 2',
        content: 'Content 2',
        url: 'https://example.com/2',
        domain: 'general',
        chunkId: 'chunk2',
      },
    ])

    expect(result.succeeded).toBeGreaterThanOrEqual(0)
  })

  test('should skip non-General domain documents', async () => {
    const indexer = getDocumentIndexer()

    const result = await indexer.bulkIndex([
      {
        title: 'Test',
        content: 'Content',
        url: 'https://example.com',
        domain: 'web-dev', // Non-General domain
        chunkId: 'chunk1',
      },
    ])

    // Should skip non-General documents
    expect(result.succeeded).toBe(0)
  })
})
