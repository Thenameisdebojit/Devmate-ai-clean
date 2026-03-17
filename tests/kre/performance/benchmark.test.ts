/**
 * Performance Benchmarks for KRE Phase 1
 * Measures latency, throughput, and recall metrics
 */

import { KREEngine } from '@/lib/kre/KREEngine'
import { RetrievalOrchestrator } from '@/lib/kre/RetrievalOrchestrator'
import { HybridSearchFusion } from '@/lib/kre/search/HybridSearchFusion'
import { QueryNormalizer } from '@/lib/kre/QueryNormalizer'

describe('KRE Performance Benchmarks', () => {
  let kreEngine: KREEngine
  let orchestrator: RetrievalOrchestrator
  const testUserId = 'test-user-benchmark'
  const testGroupIds: string[] = []

  beforeAll(() => {
    kreEngine = new KREEngine()
    orchestrator = new RetrievalOrchestrator()
  })

  describe('Latency Benchmarks', () => {
    test('P50 latency should be < 2s', async () => {
      const queries = [
        'What is quantum computing?',
        'How does machine learning work?',
        'Explain neural networks',
        'What is artificial intelligence?',
        'How do computers process information?',
      ]

      const latencies: number[] = []

      for (const query of queries) {
        const startTime = Date.now()
        await kreEngine.search(query, {
          userId: testUserId,
          groupIds: testGroupIds,
        })
        latencies.push(Date.now() - startTime)
      }

      latencies.sort((a, b) => a - b)
      const p50Latency = latencies[Math.ceil(0.5 * latencies.length) - 1]

      console.log(`P50 Latency: ${p50Latency}ms`)
      expect(p50Latency).toBeLessThan(2000) // 2 seconds
    }, 60000)

    test('P95 latency should be < 5s', async () => {
      const queries = [
        'What is quantum computing?',
        'How does machine learning work?',
        'Explain neural networks',
        'What is artificial intelligence?',
        'How do computers process information?',
        'What is the difference between CPU and GPU?',
        'Explain blockchain technology',
        'What is cloud computing?',
        'How does encryption work?',
        'What is the internet of things?',
      ]

      const latencies: number[] = []

      for (const query of queries) {
        const startTime = Date.now()
        await kreEngine.search(query, {
          userId: testUserId,
          groupIds: testGroupIds,
        })
        latencies.push(Date.now() - startTime)
      }

      latencies.sort((a, b) => a - b)
      const p95Latency = latencies[Math.ceil(0.95 * latencies.length) - 1]

      console.log(`P95 Latency: ${p95Latency}ms`)
      expect(p95Latency).toBeLessThan(5000) // 5 seconds
    }, 120000)

    test('P99 latency should be < 10s', async () => {
      const queries = Array(20).fill(null).map((_, i) => `Test query ${i + 1}`)

      const latencies: number[] = []

      for (const query of queries) {
        const startTime = Date.now()
        await kreEngine.search(query, {
          userId: testUserId,
          groupIds: testGroupIds,
        })
        latencies.push(Date.now() - startTime)
      }

      latencies.sort((a, b) => a - b)
      const p99Latency = latencies[Math.ceil(0.99 * latencies.length) - 1]

      console.log(`P99 Latency: ${p99Latency}ms`)
      expect(p99Latency).toBeLessThan(10000) // 10 seconds
    }, 300000)
  })

  describe('Throughput Benchmarks', () => {
    test('should handle 10 concurrent requests', async () => {
      const queries = Array(10).fill(null).map((_, i) => `Concurrent query ${i + 1}`)
      
      const startTime = Date.now()
      const promises = queries.map(query =>
        kreEngine.search(query, {
          userId: testUserId,
          groupIds: testGroupIds,
        })
      )
      
      await Promise.all(promises)
      const totalTime = Date.now() - startTime
      const throughput = (queries.length / totalTime) * 1000 // queries per second

      console.log(`Throughput: ${throughput.toFixed(2)} queries/second`)
      expect(throughput).toBeGreaterThan(0.5) // At least 0.5 queries/second
    }, 120000)
  })

  describe('Recall Benchmarks', () => {
    test('recall@10 should be > 0.5 for relevant queries', async () => {
      const query = 'quantum computing'
      const response = await kreEngine.search(query, {
        userId: testUserId,
        groupIds: testGroupIds,
      })

      const top10 = response.chunks.slice(0, 10)
      const relevantCount = top10.filter((chunk) => 
        chunk.content.toLowerCase().includes('quantum') ||
        chunk.content.toLowerCase().includes('computing') ||
        chunk.metadata?.title?.toLowerCase().includes('quantum') ||
        chunk.metadata?.title?.toLowerCase().includes('computing')
      ).length

      const recall = top10.length > 0 ? relevantCount / top10.length : 0
      console.log(`Recall@10: ${recall.toFixed(2)}`)
      expect(recall).toBeGreaterThanOrEqual(0.5)
    }, 30000)

    test('recall@20 should be > 0.6 for relevant queries', async () => {
      const query = 'machine learning'
      const response = await kreEngine.search(query, {
        userId: testUserId,
        groupIds: testGroupIds,
      })

      const top20 = response.chunks.slice(0, 20)
      const relevantCount = top20.filter((chunk) => 
        chunk.content.toLowerCase().includes('machine') ||
        chunk.content.toLowerCase().includes('learning') ||
        chunk.metadata?.title?.toLowerCase().includes('machine') ||
        chunk.metadata?.title?.toLowerCase().includes('learning')
      ).length

      const recall = top20.length > 0 ? relevantCount / top20.length : 0
      console.log(`Recall@20: ${recall.toFixed(2)}`)
      expect(recall).toBeGreaterThanOrEqual(0.6)
    }, 30000)
  })

  describe('Retrieval Orchestrator Performance', () => {
    test('parallel retrieval should complete within timeout', async () => {
      const queryNormalizer = new QueryNormalizer()
      const normalizedQuery = await queryNormalizer.normalize('test query')

      const startTime = Date.now()
      await orchestrator.retrieve('test query', normalizedQuery, {
        userId: testUserId,
        groupIds: testGroupIds,
      })
      const duration = Date.now() - startTime

      console.log(`Retrieval Orchestrator Duration: ${duration}ms`)
      expect(duration).toBeLessThan(10000) // 10 seconds
    }, 30000)
  })

  describe('Hybrid Search Fusion Performance', () => {
    test('fusion should complete within 100ms', async () => {
      const fusion = new HybridSearchFusion(60)
      
      // Mock results
      const bm25Results = Array(20).fill(null).map((_, i) => ({
        content: `BM25 result ${i + 1}`,
        source: 'kb' as const,
        url: `https://example.com/bm25-${i + 1}`,
        confidence: 0.9 - i * 0.05,
        modality: 'text' as const,
        metadata: { url: `https://example.com/bm25-${i + 1}`, domain: 'general' },
      }))

      const vectorResults = Array(20).fill(null).map((_, i) => ({
        content: `Vector result ${i + 1}`,
        source: 'kb' as const,
        url: `https://example.com/vector-${i + 1}`,
        confidence: 0.85 - i * 0.05,
        modality: 'text' as const,
        metadata: { url: `https://example.com/vector-${i + 1}`, domain: 'general' },
      }))

      const iterations = 100
      const latencies: number[] = []

      for (let i = 0; i < iterations; i++) {
        const startTime = Date.now()
        fusion.fuse(bm25Results, vectorResults, 20)
        latencies.push(Date.now() - startTime)
      }

      latencies.sort((a, b) => a - b)
      const p95Latency = latencies[Math.ceil(0.95 * latencies.length) - 1]

      console.log(`Hybrid Fusion P95 Latency: ${p95Latency}ms`)
      expect(p95Latency).toBeLessThan(100) // 100ms
    })
  })
})
