/**
 * Integration test: Health Endpoint
 * Tests health check endpoint behavior
 */

import { NextRequest } from 'next/server'
import { GET as healthGET } from '@/app/api/kre/health/route'

// Mock dependencies
jest.mock('@/lib/kre/config', () => ({
  isKREEnabled: jest.fn().mockReturnValue(true),
}))

jest.mock('@/lib/kre/search/ElasticsearchClient', () => ({
  getElasticsearchClient: jest.fn().mockReturnValue({
    healthCheck: jest.fn().mockResolvedValue(true),
  }),
}))

jest.mock('@/lib/cache/RedisClient', () => ({
  getRedisClient: jest.fn().mockReturnValue({
    ping: jest.fn().mockResolvedValue('PONG'),
    isAvailable: jest.fn().mockReturnValue(true),
  }),
}))

describe('Health Endpoint Integration', () => {
  test('should return health status', async () => {
    const req = new NextRequest('http://localhost/api/kre/health', {
      method: 'GET',
    })

    const response = await healthGET(req)
    expect(response.status).toBe(200)

    const data = await response.json()
    expect(data).toHaveProperty('status')
    expect(data).toHaveProperty('kreEnabled')
    expect(data).toHaveProperty('services')
  })

  test('should report unhealthy when services fail', async () => {
    const { getElasticsearchClient } = require('@/lib/kre/search/ElasticsearchClient')
    getElasticsearchClient().healthCheck.mockResolvedValueOnce(false)

    const req = new NextRequest('http://localhost/api/kre/health', {
      method: 'GET',
    })

    const response = await healthGET(req)
    const data = await response.json()

    // Should still return 200 but with unhealthy status
    expect(response.status).toBe(200)
    expect(data.services.elasticsearch).toBe(false)
  })
})
