/**
 * Integration test: Hybrid search (BM25 + Vector fusion)
 */

import { HybridSearchFusion } from '@/lib/kre/search/HybridSearchFusion'
import { ContextChunk } from '@/lib/kre/types'

describe('Hybrid Search Fusion', () => {
  let fusion: HybridSearchFusion

  beforeAll(() => {
    fusion = new HybridSearchFusion(60) // k=60
  })

  test('should fuse BM25 and Vector results', () => {
    const bm25Results: ContextChunk[] = [
      {
        content: 'BM25 result 1',
        source: 'kb',
        url: 'https://example.com/1',
        confidence: 0.9,
        modality: 'text',
        metadata: { url: 'https://example.com/1' },
      },
      {
        content: 'BM25 result 2',
        source: 'kb',
        url: 'https://example.com/2',
        confidence: 0.8,
        modality: 'text',
        metadata: { url: 'https://example.com/2' },
      },
    ]

    const vectorResults: ContextChunk[] = [
      {
        content: 'Vector result 1',
        source: 'kb',
        url: 'https://example.com/1', // Same as BM25 result 1
        confidence: 0.85,
        modality: 'text',
        metadata: { url: 'https://example.com/1' },
      },
      {
        content: 'Vector result 3',
        source: 'kb',
        url: 'https://example.com/3',
        confidence: 0.75,
        modality: 'text',
        metadata: { url: 'https://example.com/3' },
      },
    ]

    const fused = fusion.fuse(bm25Results, vectorResults, 10)

    expect(fused.length).toBeGreaterThan(0)
    expect(fused.length).toBeLessThanOrEqual(10)

    // Check that duplicate URLs are deduplicated
    const urls = fused.map(chunk => chunk.url).filter(Boolean)
    const uniqueUrls = new Set(urls)
    expect(urls.length).toBe(uniqueUrls.size)

    // Check that results are sorted by RRF score
    for (let i = 1; i < fused.length; i++) {
      const prevScore = fused[i - 1].metadata?.hybridScore || 0
      const currScore = fused[i].metadata?.hybridScore || 0
      expect(prevScore).toBeGreaterThanOrEqual(currScore)
    }
  })

  test('should handle empty results', () => {
    const fused = fusion.fuse([], [], 10)
    expect(fused).toEqual([])
  })

  test('should handle single result set', () => {
    const bm25Results: ContextChunk[] = [
      {
        content: 'Result 1',
        source: 'kb',
        url: 'https://example.com/1',
        confidence: 0.9,
        modality: 'text',
        metadata: { url: 'https://example.com/1' },
      },
    ]

    const fused = fusion.fuse(bm25Results, [], 10)
    expect(fused.length).toBe(1)
    expect(fused[0].url).toBe('https://example.com/1')
  })
})
