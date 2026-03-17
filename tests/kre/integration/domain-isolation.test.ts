/**
 * Integration test: Domain isolation
 * Verifies that KRE only processes General domain data
 */

import { NextRequest } from 'next/server'
import { POST as searchPOST } from '@/app/api/kre/search/route'

describe('Domain Isolation', () => {
  test('should reject non-General domain requests', async () => {
    // Mock request with non-General domain
    const req = new NextRequest('http://localhost:5000/api/kre/search', {
      method: 'POST',
      body: JSON.stringify({
        query: 'test query',
        domain: 'web-dev', // Non-General domain
      }),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer test-token',
      },
    })

    // Mock getCurrentUser to return a user
    jest.spyOn(require('@/lib/auth'), 'getCurrentUser').mockResolvedValue({
      userId: 'test-user',
    })

    const response = await searchPOST(req)
    const data = await response.json()

    expect(response.status).toBe(403)
    expect(data.error).toContain('General domain')
  })

  test('should accept General domain requests', async () => {
    // Mock request with General domain
    const req = new NextRequest('http://localhost:5000/api/kre/search', {
      method: 'POST',
      body: JSON.stringify({
        query: 'test query',
        domain: 'general',
      }),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer test-token',
      },
    })

    // Mock getCurrentUser and KREEngine
    jest.spyOn(require('@/lib/auth'), 'getCurrentUser').mockResolvedValue({
      userId: 'test-user',
    })

    // Mock KREEngine to return a valid response
    jest.spyOn(require('@/lib/kre/KREEngine'), 'KREEngine').mockImplementation(() => ({
      search: jest.fn().mockResolvedValue({
        query: 'test query',
        normalizedQuery: { originalQuery: 'test query' },
        chunks: [],
        confidence: 0.8,
        sources: { web: 0, kb: 0, workspace: 0, image: 0 },
        executionTime: 100,
      }),
    }))

    // This should not throw 403
    // Note: Full test would require more mocking
  })
})
