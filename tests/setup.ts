/**
 * Jest test setup
 * Configure test environment and mocks
 */

// Mock environment variables
process.env.NODE_ENV = 'test'
process.env.KRE_ENABLED = 'true'
process.env.KRE_WEB_SEARCH_ENABLED = 'true'
process.env.KRE_KB_SEARCH_ENABLED = 'true'

// Mock external services
jest.mock('@/lib/mongodb', () => ({
  connectDB: jest.fn().mockResolvedValue(undefined),
}))

jest.mock('@/lib/cache/RedisClient', () => ({
  getRedisClient: jest.fn().mockReturnValue({
    ping: jest.fn().mockResolvedValue('PONG'),
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue(true),
    isAvailable: jest.fn().mockReturnValue(true),
  }),
}))

// Increase timeout for integration tests
jest.setTimeout(30000)
