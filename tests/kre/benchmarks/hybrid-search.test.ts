/**
 * Performance benchmarks for hybrid search
 * Measures latency and recall@10 improvements using deterministic fixtures
 */

import { HybridSearchFusion } from '@/lib/kre/search/HybridSearchFusion'
import { ContextChunk } from '@/lib/kre/types'
import fixtures from '../fixtures/search-fixtures.json'

describe('Hybrid Search Benchmarks', () => {
  let fusion: HybridSearchFusion

  beforeAll(() => {
    fusion = new HybridSearchFusion(60)
  })

  test('should complete fusion within acceptable latency (P50, P95, P99)', () => {
    const latencies: number[] = []
    const iterations = 100

    // Generate test data
    const bm25Results: ContextChunk[] = Array.from({ length: 100 }, (_, i) => ({
      content: `BM25 result ${i}`,
      source: 'kb',
      url: `https://example.com/bm25-${i}`,
      confidence: 0.9 - i * 0.01,
      modality: 'text',
      metadata: { url: `https://example.com/bm25-${i}`, source: 'bm25' },
    }))

    const vectorResults: ContextChunk[] = Array.from({ length: 100 }, (_, i) => ({
      content: `Vector result ${i}`,
      source: 'kb',
      url: `https://example.com/vector-${i}`,
      confidence: 0.85 - i * 0.01,
      modality: 'text',
      metadata: { url: `https://example.com/vector-${i}` },
    }))

    // Measure latency across multiple iterations
    for (let i = 0; i < iterations; i++) {
      const startTime = Date.now()
      fusion.fuse(bm25Results, vectorResults, 20)
      latencies.push(Date.now() - startTime)
    }

    // Calculate percentiles
    latencies.sort((a, b) => a - b)
    const p50 = latencies[Math.floor(iterations * 0.5)]
    const p95 = latencies[Math.floor(iterations * 0.95)]
    const p99 = latencies[Math.floor(iterations * 0.99)]

    console.log(`[Benchmark] Latency - P50: ${p50}ms, P95: ${p95}ms, P99: ${p99}ms`)

    expect(p50).toBeLessThan(50) // P50 should be < 50ms
    expect(p95).toBeLessThan(100) // P95 should be < 100ms
    expect(p99).toBeLessThan(200) // P99 should be < 200ms
  })

  test('should improve recall@10 vs vector-only using deterministic fixtures', () => {
    // Use fixture data for deterministic testing
    const query = fixtures.queries[0] // "What is quantum computing?"
    const expectedDocs = query.expectedDocs

    // Simulate BM25 results (keyword-based, finds exact matches)
    const bm25Results: ContextChunk[] = fixtures.documents
      .filter(doc => query.keywords.some(kw => doc.content.toLowerCase().includes(kw.toLowerCase())))
      .slice(0, 10)
      .map((doc, idx) => ({
        content: doc.content,
        source: 'kb' as const,
        url: doc.url,
        confidence: 0.9 - idx * 0.05,
        modality: 'text' as const,
        metadata: { url: doc.url, title: doc.title, source: 'bm25', domain: 'general' },
      }))

    // Simulate vector results (semantic similarity, may miss exact keywords)
    const vectorResults: ContextChunk[] = fixtures.documents
      .slice(0, 8) // Vector search might miss some keyword matches
      .map((doc, idx) => ({
        content: doc.content,
        source: 'kb' as const,
        url: doc.url,
        confidence: 0.85 - idx * 0.05,
        modality: 'text' as const,
        metadata: { url: doc.url, title: doc.title, domain: 'general' },
      }))

    // Calculate recall@10 for vector-only
    const vectorOnlyUrls = vectorResults.slice(0, 10).map(c => c.url)
    const vectorRecall = expectedDocs.filter(url => vectorOnlyUrls.includes(url)).length / expectedDocs.length

    // Calculate recall@10 for hybrid fusion
    const fused = fusion.fuse(bm25Results, vectorResults, 10)
    const fusedUrls = fused.map(c => c.url)
    const hybridRecall = expectedDocs.filter(url => fusedUrls.includes(url)).length / expectedDocs.length

    console.log(`[Benchmark] Recall@10 - Vector-only: ${(vectorRecall * 100).toFixed(1)}%, Hybrid: ${(hybridRecall * 100).toFixed(1)}%`)

    // Hybrid should improve or maintain recall
    expect(hybridRecall).toBeGreaterThanOrEqual(vectorRecall)
    
    // In this deterministic case, hybrid should find at least one expected doc
    expect(hybridRecall).toBeGreaterThan(0)
  })

  test('should deduplicate results by URL correctly', () => {
    // Create overlapping results
    const bm25Results: ContextChunk[] = [
      { content: 'A', source: 'kb', url: 'https://example.com/a', confidence: 0.9, modality: 'text', metadata: { url: 'https://example.com/a', source: 'bm25' } },
      { content: 'B', source: 'kb', url: 'https://example.com/b', confidence: 0.8, modality: 'text', metadata: { url: 'https://example.com/b', source: 'bm25' } },
    ]

    const vectorResults: ContextChunk[] = [
      { content: 'A', source: 'kb', url: 'https://example.com/a', confidence: 0.85, modality: 'text', metadata: { url: 'https://example.com/a' } },
      { content: 'C', source: 'kb', url: 'https://example.com/c', confidence: 0.75, modality: 'text', metadata: { url: 'https://example.com/c' } },
    ]

    const fused = fusion.fuse(bm25Results, vectorResults, 10)
    const urls = fused.map(chunk => chunk.url).filter(Boolean)

    // Should have 3 unique URLs (A, B, C), not 4
    expect(urls.length).toBe(3)
    expect(new Set(urls).size).toBe(3) // All unique
  })
})
