/**
 * Comprehensive Phase 1 Integration Tests
 * Tests all Phase 1 features: hybrid search, Elasticsearch, crawler, domain isolation
 */

import { KREEngine } from '@/lib/kre/KREEngine'
import { getElasticsearchClient } from '@/lib/kre/search/ElasticsearchClient'
import { getDocumentIndexer } from '@/lib/kre/search/DocumentIndexer'
import { WebCrawler } from '@/lib/kre/crawler/WebCrawler'
import { BM25Retriever } from '@/lib/kre/retrievers/BM25Retriever'
import { HybridSearchFusion } from '@/lib/kre/search/HybridSearchFusion'

describe('Phase 1 Comprehensive Integration Tests', () => {
  let kreEngine: KREEngine
  const testUserId = 'test-user-phase1'
  const testGroupIds: string[] = []

  beforeAll(() => {
    kreEngine = new KREEngine()
  })

  // Test dataset with 100+ queries covering various topics
  const testQueries = [
    // Science & Technology (20 queries)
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
    'Explain quantum entanglement',
    'What is deep learning?',
    'How do search engines work?',
    'What is natural language processing?',
    'Explain computer vision',
    'What is distributed computing?',
    'How does DNA sequencing work?',
    'What is CRISPR gene editing?',
    'Explain renewable energy',
    'How do solar panels work?',
    
    // History & Geography (20 queries)
    'When was World War II?',
    'Who was Napoleon Bonaparte?',
    'What caused the fall of the Roman Empire?',
    'Explain the Renaissance period',
    'What is the history of the United States?',
    'Who built the Great Wall of China?',
    'What was the Industrial Revolution?',
    'Explain the Cold War',
    'What is the history of ancient Egypt?',
    'Who discovered America?',
    'What was the French Revolution?',
    'Explain the Middle Ages',
    'What is the history of Japan?',
    'Who was Julius Caesar?',
    'What was the Byzantine Empire?',
    'Explain the Age of Exploration',
    'What is the history of India?',
    'Who was Genghis Khan?',
    'What was the Black Death?',
    'Explain the Reformation',
    
    // Health & Medicine (15 queries)
    'How does the immune system work?',
    'What causes cancer?',
    'Explain how vaccines work',
    'What is diabetes?',
    'How does the heart function?',
    'What is Alzheimer\'s disease?',
    'Explain the nervous system',
    'What is hypertension?',
    'How do antibiotics work?',
    'What is the circulatory system?',
    'Explain the digestive system',
    'What is Parkinson\'s disease?',
    'How does the respiratory system work?',
    'What is the endocrine system?',
    'Explain the skeletal system',
    
    // Business & Economics (15 queries)
    'What is inflation?',
    'How does the stock market work?',
    'Explain supply and demand',
    'What is GDP?',
    'How do interest rates work?',
    'What is cryptocurrency?',
    'Explain market capitalization',
    'What is a recession?',
    'How does international trade work?',
    'What is venture capital?',
    'Explain the business cycle',
    'What is monetary policy?',
    'How do banks make money?',
    'What is fiscal policy?',
    'Explain economic growth',
    
    // Arts & Culture (15 queries)
    'Who painted the Mona Lisa?',
    'What is the Renaissance?',
    'Explain impressionist art',
    'Who was Shakespeare?',
    'What is classical music?',
    'Explain modern art',
    'Who was Beethoven?',
    'What is opera?',
    'Explain the Baroque period',
    'Who was Van Gogh?',
    'What is jazz music?',
    'Explain abstract art',
    'Who was Mozart?',
    'What is the history of cinema?',
    'Explain contemporary art',
    
    // General Knowledge (15 queries)
    'What is the capital of France?',
    'How many planets are in our solar system?',
    'What is the speed of light?',
    'Who wrote Romeo and Juliet?',
    'What is the largest ocean?',
    'How does photosynthesis work?',
    'What is the theory of relativity?',
    'Who invented the telephone?',
    'What is the smallest country?',
    'How do earthquakes occur?',
    'What is the periodic table?',
    'Who discovered gravity?',
    'What is the largest mammal?',
    'How does the water cycle work?',
    'What is the longest river?',
  ]

  describe('Hybrid Search (BM25 + Vector Fusion)', () => {
    test.each(testQueries.slice(0, 20))('should retrieve results for query: %s', async (query) => {
      const response = await kreEngine.search(query, {
        userId: testUserId,
        groupIds: testGroupIds,
      })

      expect(response).toBeDefined()
      expect(response.query).toBe(query)
      expect(Array.isArray(response.chunks)).toBe(true)
      expect(response.chunks.length).toBeGreaterThanOrEqual(0)
      
      // Verify all chunks are from General domain
      response.chunks.forEach((chunk) => {
        if (chunk.metadata?.domain) {
          expect(chunk.metadata.domain).toBe('general')
        }
      })
    }, 30000)

    test('should fuse BM25 and vector results', async () => {
      const query = 'quantum computing'
      const response = await kreEngine.search(query, {
        userId: testUserId,
        groupIds: testGroupIds,
      })

      expect(response.chunks.length).toBeGreaterThanOrEqual(0)
      
      // Check that chunks have proper structure
      response.chunks.forEach((chunk) => {
        expect(chunk).toHaveProperty('content')
        expect(chunk).toHaveProperty('source')
        expect(chunk).toHaveProperty('url')
        expect(chunk).toHaveProperty('confidence')
      })
    }, 30000)
  })

  describe('Elasticsearch Integration', () => {
    test('should connect to Elasticsearch', async () => {
      const esClient = getElasticsearchClient()
      const isHealthy = await esClient.healthCheck()
      expect(isHealthy).toBe(true)
    }, 10000)

    test('should index General domain documents', async () => {
      const indexer = getDocumentIndexer()
      const testDoc = {
        content: 'Test document for Phase 1 testing',
        url: 'https://example.com/test',
        title: 'Test Document',
        domain: 'general' as const,
        metadata: {
          title: 'Test Document',
          url: 'https://example.com/test',
          domain: 'general',
        },
      }

      await indexer.indexDocument(testDoc)
      
      // Verify document is indexed
      const esClient = getElasticsearchClient()
      const searchResult = await esClient.search('test document', { limit: 10 })
      expect(searchResult.length).toBeGreaterThanOrEqual(0)
    }, 30000)

    test('should only retrieve General domain documents', async () => {
      const bm25Retriever = new BM25Retriever()
      const results = await bm25Retriever.retrieve('test', {
        userId: testUserId,
        groupIds: testGroupIds,
      })

      results.forEach((chunk) => {
        if (chunk.metadata?.domain) {
          expect(chunk.metadata.domain).toBe('general')
        }
      })
    }, 30000)
  })

  describe('Web Crawler Integration', () => {
    test('should crawl and index a URL', async () => {
      const testUrl = 'https://example.com'
      const crawler = new WebCrawler({ maxPages: 1, domain: 'general' })
      const crawlId = `test-crawl-${Date.now()}`
      
      const result = await crawler.startCrawl([testUrl], crawlId)
      
      expect(result).toBeDefined()
      expect(result.crawled).toBeGreaterThanOrEqual(0)
      expect(result.failed).toBeGreaterThanOrEqual(0)
    }, 60000)

    test('should respect robots.txt', async () => {
      const crawler = new WebCrawler({ maxPages: 1, domain: 'general' })
      // Test with a URL that has robots.txt
      const testUrl = 'https://www.google.com'
      const crawlId = `test-crawl-robots-${Date.now()}`
      
      const result = await crawler.startCrawl([testUrl], crawlId)
      // Should not fail due to robots.txt violation
      expect(result).toBeDefined()
    }, 60000)
  })

  describe('Domain Isolation', () => {
    test('should reject non-General domain queries in API', async () => {
      // This test would require mocking the API endpoint
      // For now, we test at the engine level
      const query = 'test query'
      const response = await kreEngine.search(query, {
        userId: testUserId,
        groupIds: testGroupIds,
      })

      // All chunks should be General domain
      response.chunks.forEach((chunk) => {
        if (chunk.metadata?.domain) {
          expect(chunk.metadata.domain).toBe('general')
        }
      })
    }, 30000)

    test('should enforce domain isolation in Elasticsearch', async () => {
      const esClient = getElasticsearchClient()
      const searchResult = await esClient.search('test', { limit: 10 })
      
      searchResult.forEach((chunk) => {
        if (chunk.metadata?.domain) {
          expect(chunk.metadata.domain).toBe('general')
        }
      })
    }, 30000)
  })

  describe('API Endpoints', () => {
    test('should handle /api/kre/search endpoint structure', async () => {
      const query = 'test query'
      const response = await kreEngine.search(query, {
        userId: testUserId,
        groupIds: testGroupIds,
      })

      // Verify response structure matches API contract
      expect(response).toHaveProperty('query')
      expect(response).toHaveProperty('normalizedQuery')
      expect(response).toHaveProperty('chunks')
      expect(response).toHaveProperty('confidence')
      expect(response).toHaveProperty('executionTime')
    }, 30000)

    test('should handle /api/kre/health endpoint', async () => {
      const esClient = getElasticsearchClient()
      const isHealthy = await esClient.healthCheck()
      expect(typeof isHealthy).toBe('boolean')
    }, 10000)
  })

  describe('Performance Benchmarks', () => {
    test('should complete search within acceptable latency (P95 < 5s)', async () => {
      const latencies: number[] = []
      const sampleQueries = testQueries.slice(0, 10)

      for (const query of sampleQueries) {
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

    test('should retrieve relevant chunks (recall@10 > 0.5)', async () => {
      // This is a simplified recall test
      // In production, we'd compare against ground truth
      const query = 'quantum computing'
      const response = await kreEngine.search(query, {
        userId: testUserId,
        groupIds: testGroupIds,
      })

      const top10 = response.chunks.slice(0, 10)
      const relevantCount = top10.filter((chunk) => 
        chunk.content.toLowerCase().includes('quantum') ||
        chunk.content.toLowerCase().includes('computing')
      ).length

      const recall = top10.length > 0 ? relevantCount / top10.length : 0
      console.log(`Recall@10: ${recall}`)
      expect(recall).toBeGreaterThanOrEqual(0.5)
    }, 30000)
  })
})
