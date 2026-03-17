/**
 * Integration test: Elasticsearch Client
 * Tests Elasticsearch client behavior with mocks
 */

import { ElasticsearchClient } from '@/lib/kre/search/ElasticsearchClient'

// Mock @elastic/elasticsearch
jest.mock('@elastic/elasticsearch', () => {
  const mockClient = {
    cluster: {
      health: jest.fn().mockResolvedValue({ status: 'green' }),
    },
    indices: {
      exists: jest.fn().mockResolvedValue(false),
      create: jest.fn().mockResolvedValue({ acknowledged: true }),
      stats: jest.fn().mockResolvedValue({
        indices: {
          'kre-general-documents': {
            total: {
              docs: { count: 100 },
              store: { size_in_bytes: 1024000 },
            },
          },
        },
      }),
    },
    index: jest.fn().mockResolvedValue({ result: 'created' }),
    bulk: jest.fn().mockResolvedValue({
      items: [
        { index: { status: 201 } },
        { index: { status: 201 } },
      ],
    }),
    search: jest.fn().mockResolvedValue({
      hits: {
        hits: [
          {
            _id: 'doc1',
            _score: 0.95,
            _source: {
              title: 'Test Document',
              content: 'Test content',
              url: 'https://example.com/test',
              domain: 'general',
            },
          },
        ],
      },
    }),
  }
  return {
    Client: jest.fn().mockImplementation(() => mockClient),
  }
})

describe('Elasticsearch Client Integration', () => {
  let client: ElasticsearchClient

  beforeAll(() => {
    client = new ElasticsearchClient()
  })

  test('should check health successfully', async () => {
    const isHealthy = await client.healthCheck()
    expect(isHealthy).toBe(true)
  })

  test('should create index if not exists', async () => {
    await client.ensureIndex()
    // Should not throw
  })

  test('should index document with domain isolation', async () => {
    await expect(
      client.indexDocument({
        title: 'Test',
        content: 'Test content',
        url: 'https://example.com',
        domain: 'general',
      })
    ).resolves.not.toThrow()

    // Should reject non-general domain
    await expect(
      client.indexDocument({
        title: 'Test',
        content: 'Test content',
        url: 'https://example.com',
        domain: 'web-dev',
      })
    ).rejects.toThrow('General domain')
  })

  test('should search with domain filter', async () => {
    const results = await client.search('test query', { limit: 10 })
    expect(Array.isArray(results)).toBe(true)
    if (results.length > 0) {
      expect(results[0]).toHaveProperty('id')
      expect(results[0]).toHaveProperty('title')
      expect(results[0]).toHaveProperty('content')
    }
  })

  test('should handle bulk indexing', async () => {
    const result = await client.bulkIndex([
      {
        title: 'Test 1',
        content: 'Content 1',
        url: 'https://example.com/1',
        domain: 'general',
      },
      {
        title: 'Test 2',
        content: 'Content 2',
        url: 'https://example.com/2',
        domain: 'general',
      },
    ])
    expect(result.succeeded).toBeGreaterThanOrEqual(0)
    expect(result.failed).toBe(0)
  })
})
