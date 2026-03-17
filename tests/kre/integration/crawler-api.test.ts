/**
 * Integration test: Crawler API
 * Tests crawler API endpoints with mocked dependencies
 */

import { NextRequest } from 'next/server'
import { POST as crawlPOST } from '@/app/api/kre/crawl/route'
import { GET as statusGET } from '@/app/api/kre/crawl/status/route'

// Mock dependencies
jest.mock('@/lib/auth', () => ({
  getCurrentUser: jest.fn(),
}))

jest.mock('@/lib/mongodb', () => ({
  connectDB: jest.fn().mockResolvedValue(undefined),
}))

jest.mock('@/models/User', () => ({
  default: {
    findById: jest.fn(),
  },
}))

jest.mock('@/lib/kre/crawler/WebCrawler', () => ({
  WebCrawler: jest.fn().mockImplementation(() => ({
    startCrawl: jest.fn().mockResolvedValue({
      crawled: 5,
      failed: 0,
      queued: 10,
    }),
  })),
}))

describe('Crawler API Integration', () => {
  const mockAdminUser = { _id: 'admin-user', role: 'admin' }
  const mockRegularUser = { _id: 'regular-user', role: 'user' }

  beforeEach(() => {
    jest.clearAllMocks()
  })

  test('should reject non-authenticated requests', async () => {
    const { getCurrentUser } = require('@/lib/auth')
    getCurrentUser.mockResolvedValueOnce(null)

    const req = new NextRequest('http://localhost/api/kre/crawl', {
      method: 'POST',
      body: JSON.stringify({
        urls: ['https://example.com'],
        domain: 'general',
      }),
    })

    const response = await crawlPOST(req)
    expect(response.status).toBe(401)
  })

  test('should reject non-admin users', async () => {
    const { getCurrentUser } = require('@/lib/auth')
    const { default: User } = require('@/models/User')

    getCurrentUser.mockResolvedValueOnce({ userId: 'regular-user' })
    User.findById.mockResolvedValueOnce(mockRegularUser)

    const req = new NextRequest('http://localhost/api/kre/crawl', {
      method: 'POST',
      body: JSON.stringify({
        urls: ['https://example.com'],
        domain: 'general',
      }),
    })

    const response = await crawlPOST(req)
    expect(response.status).toBe(403)
  })

  test('should accept admin requests for General domain', async () => {
    const { getCurrentUser } = require('@/lib/auth')
    const { default: User } = require('@/models/User')

    getCurrentUser.mockResolvedValueOnce({ userId: 'admin-user' })
    User.findById.mockResolvedValueOnce(mockAdminUser)

    const req = new NextRequest('http://localhost/api/kre/crawl', {
      method: 'POST',
      body: JSON.stringify({
        urls: ['https://example.com'],
        domain: 'general',
      }),
    })

    const response = await crawlPOST(req)
    expect(response.status).toBe(202)
    
    const data = await response.json()
    expect(data).toHaveProperty('crawlId')
    expect(data).toHaveProperty('status', 'started')
  })

  test('should reject non-General domain crawl requests', async () => {
    const { getCurrentUser } = require('@/lib/auth')
    const { default: User } = require('@/models/User')

    getCurrentUser.mockResolvedValueOnce({ userId: 'admin-user' })
    User.findById.mockResolvedValueOnce(mockAdminUser)

    const req = new NextRequest('http://localhost/api/kre/crawl', {
      method: 'POST',
      body: JSON.stringify({
        urls: ['https://example.com'],
        domain: 'web-dev',
      }),
    })

    const response = await crawlPOST(req)
    expect(response.status).toBe(403)
  })

  test('should return crawl status for admin', async () => {
    const { getCurrentUser } = require('@/lib/auth')
    const { default: User } = require('@/models/User')

    getCurrentUser.mockResolvedValueOnce({ userId: 'admin-user' })
    User.findById.mockResolvedValueOnce(mockAdminUser)

    // Set up global crawl jobs
    ;(global as any).crawlJobs = {
      'test-crawl-id': {
        status: 'running',
        urlsCrawled: 5,
        urlsQueued: 10,
        urlsIndexed: 3,
        errors: 0,
        startTime: Date.now(),
      },
    }

    const req = new NextRequest('http://localhost/api/kre/crawl/status?crawlId=test-crawl-id', {
      method: 'GET',
    })

    const response = await statusGET(req)
    expect(response.status).toBe(200)

    const data = await response.json()
    expect(data).toHaveProperty('crawlId', 'test-crawl-id')
    expect(data).toHaveProperty('status')
  })
})
