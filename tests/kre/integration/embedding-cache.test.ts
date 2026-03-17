/**
 * Integration test: Embedding Cache
 * Tests embedding cache behavior with mocked Redis
 */

import { EmbeddingCache } from '@/lib/kre/cache/EmbeddingCache'

// Mock Redis cache
jest.mock('@/lib/cache/RedisCache', () => {
  const cache = new Map<string, string>()

  return {
    getRedisCache: jest.fn().mockReturnValue({
      get: jest.fn().mockImplementation(async (layer: string, key: string) => {
        return cache.get(key) || null
      }),
      set: jest.fn().mockImplementation(async (layer: string, key: string, value: string, ttl?: number) => {
        cache.set(key, value)
      }),
    }),
  }
})

describe('Embedding Cache Integration', () => {
  let cache: EmbeddingCache

  beforeAll(() => {
    cache = new EmbeddingCache()
  })

  test('should cache and retrieve embeddings', async () => {
    const text = 'Test content for embedding'
    const embedding = [0.1, 0.2, 0.3, 0.4, 0.5]

    // Cache embedding
    await cache.set(text, embedding)

    // Retrieve embedding
    const retrieved = await cache.get(text)

    expect(retrieved).toEqual(embedding)
  })

  test('should return null for uncached text', async () => {
    const retrieved = await cache.get('uncached text')
    expect(retrieved).toBeNull()
  })

  test('should use consistent cache keys (SHA-256)', async () => {
    const text1 = 'Test content'
    const text2 = 'Test content' // Same content
    const embedding = [0.1, 0.2, 0.3]

    await cache.set(text1, embedding)
    const retrieved = await cache.get(text2)

    // Should retrieve same embedding for same content
    expect(retrieved).toEqual(embedding)
  })
})
