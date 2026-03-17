/**
 * Integration test: Full search flow
 * Tests the complete KRE search pipeline from query to response
 */

import { KREEngine } from '@/lib/kre/KREEngine'

describe('KRE Search Flow Integration', () => {
  let kreEngine: KREEngine

  beforeAll(() => {
    kreEngine = new KREEngine()
  })

  test('should perform full search and return response', async () => {
    const query = 'What is quantum computing?'
    const options = {
      userId: 'test-user-123',
      groupIds: [],
    }

    const response = await kreEngine.search(query, options)

    expect(response).toBeDefined()
    expect(response.query).toBe(query)
    expect(response.normalizedQuery).toBeDefined()
    expect(response.normalizedQuery.originalQuery).toBe(query)
    expect(Array.isArray(response.chunks)).toBe(true)
    expect(response.confidence).toBeGreaterThanOrEqual(0)
    expect(response.confidence).toBeLessThanOrEqual(1)
    expect(response.executionTime).toBeGreaterThan(0)
  }, 30000)

  test('should enforce General domain isolation', async () => {
    // This test verifies that KRE only processes General domain data
    // Implementation: Check that all chunks have domain === 'general'
    const query = 'test query'
    const response = await kreEngine.search(query, {
      userId: 'test-user-123',
    })

    // All chunks should be from General domain
    response.chunks.forEach((chunk) => {
      if (chunk.metadata?.domain) {
        expect(chunk.metadata.domain).toBe('general')
      }
    })
  }, 30000)

  test('should handle empty query gracefully', async () => {
    const response = await kreEngine.search('', {
      userId: 'test-user-123',
    })

    expect(response).toBeDefined()
    // Should return empty response or error, not crash
  })
})
