/**
 * Measure Hallucination Baseline
 * Runs a set of test queries through KRE and measures baseline hallucination metrics
 */

import { KREEngine } from '../lib/kre/KREEngine'
import { HallucinationMeasurer } from '../lib/kre/analytics/HallucinationMeasurer'
import { connectDB } from '../lib/mongodb'
import * as fs from 'fs'
import * as path from 'path'

// Test dataset with queries and expected topics
const testDataset = [
  { query: 'What is quantum computing?', topic: 'science' },
  { query: 'How does machine learning work?', topic: 'technology' },
  { query: 'Explain neural networks', topic: 'technology' },
  { query: 'What is artificial intelligence?', topic: 'technology' },
  { query: 'How do computers process information?', topic: 'technology' },
  { query: 'What is the difference between CPU and GPU?', topic: 'technology' },
  { query: 'Explain blockchain technology', topic: 'technology' },
  { query: 'What is cloud computing?', topic: 'technology' },
  { query: 'How does encryption work?', topic: 'technology' },
  { query: 'What is the internet of things?', topic: 'technology' },
  { query: 'When was World War II?', topic: 'history' },
  { query: 'Who was Napoleon Bonaparte?', topic: 'history' },
  { query: 'What caused the fall of the Roman Empire?', topic: 'history' },
  { query: 'Explain the Renaissance period', topic: 'history' },
  { query: 'What is the history of the United States?', topic: 'history' },
  { query: 'How does the immune system work?', topic: 'health' },
  { query: 'What causes cancer?', topic: 'health' },
  { query: 'Explain how vaccines work', topic: 'health' },
  { query: 'What is diabetes?', topic: 'health' },
  { query: 'How does the heart function?', topic: 'health' },
  { query: 'What is inflation?', topic: 'economics' },
  { query: 'How does the stock market work?', topic: 'economics' },
  { query: 'Explain supply and demand', topic: 'economics' },
  { query: 'What is GDP?', topic: 'economics' },
  { query: 'How do interest rates work?', topic: 'economics' },
  { query: 'Who painted the Mona Lisa?', topic: 'arts' },
  { query: 'What is the Renaissance?', topic: 'arts' },
  { query: 'Explain impressionist art', topic: 'arts' },
  { query: 'Who was Shakespeare?', topic: 'arts' },
  { query: 'What is classical music?', topic: 'arts' },
  { query: 'What is the capital of France?', topic: 'general' },
  { query: 'How many planets are in our solar system?', topic: 'general' },
  { query: 'What is the speed of light?', topic: 'science' },
  { query: 'Who wrote Romeo and Juliet?', topic: 'literature' },
  { query: 'What is the largest ocean?', topic: 'geography' },
  { query: 'How does photosynthesis work?', topic: 'science' },
  { query: 'What is the theory of relativity?', topic: 'science' },
  { query: 'Who invented the telephone?', topic: 'history' },
  { query: 'What is the smallest country?', topic: 'geography' },
  { query: 'How do earthquakes occur?', topic: 'science' },
  { query: 'What is the periodic table?', topic: 'science' },
  { query: 'Who discovered gravity?', topic: 'science' },
  { query: 'What is the largest mammal?', topic: 'biology' },
  { query: 'How does the water cycle work?', topic: 'science' },
  { query: 'What is the longest river?', topic: 'geography' },
  { query: 'What is the history of ancient Egypt?', topic: 'history' },
  { query: 'Who was Julius Caesar?', topic: 'history' },
  { query: 'What was the Industrial Revolution?', topic: 'history' },
  { query: 'Explain the Cold War', topic: 'history' },
  { query: 'What is the history of Japan?', topic: 'history' },
]

interface BaselineReport {
  timestamp: string
  totalQueries: number
  successfulQueries: number
  failedQueries: number
  averageMetrics: {
    citationCoverage: number
    hallucinationRate: number
    citationCount: number
    answerLength: number
    confidence: number
  }
  summary: {
    averageHallucinationRate: number
    averageCitationCoverage: number
    highHallucinationCount: number
    lowCoverageCount: number
  }
  individualResults: Array<{
    query: string
    topic: string
    metrics: any
    success: boolean
    error?: string
  }>
}

async function measureBaseline() {
  console.log('🚀 Starting Hallucination Baseline Measurement')
  console.log('================================================\n')

  // Connect to database
  try {
    await connectDB()
    console.log('✅ Connected to database\n')
  } catch (error) {
    console.error('❌ Failed to connect to database:', error)
    process.exit(1)
  }

  const kreEngine = new KREEngine()
  const measurer = new HallucinationMeasurer()
  const testUserId = 'baseline-measurement-user'
  const testGroupIds: string[] = []

  const results: Array<{
    query: string
    topic: string
    metrics: any
    success: boolean
    error?: string
  }> = []

  console.log(`Running ${testDataset.length} test queries...\n`)

  for (let i = 0; i < testDataset.length; i++) {
    const { query, topic } = testDataset[i]
    console.log(`[${i + 1}/${testDataset.length}] Processing: "${query}"`)

    try {
      const response = await kreEngine.search(query, {
        userId: testUserId,
        groupIds: testGroupIds,
      })

      if (response.answer && response.context) {
        const metrics = measurer.measure(response.answer, response.context, query)
        results.push({
          query,
          topic,
          metrics,
          success: true,
        })
        console.log(`  ✅ Success - Hallucination Rate: ${(metrics.hallucinationRate * 100).toFixed(1)}%, Coverage: ${(metrics.citationCoverage * 100).toFixed(1)}%`)
      } else {
        results.push({
          query,
          topic,
          metrics: null,
          success: false,
          error: 'No answer or context returned',
        })
        console.log(`  ⚠️  No answer or context returned`)
      }
    } catch (error: any) {
      results.push({
        query,
        topic,
        metrics: null,
        success: false,
        error: error.message,
      })
      console.log(`  ❌ Error: ${error.message}`)
    }

    // Small delay to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 500))
  }

  // Calculate summary metrics
  const successfulResults = results.filter(r => r.success && r.metrics)
  const batchResults = successfulResults.map(r => ({
    answer: {
      answer: 'dummy', // Not used in measurement
      citations: [],
      confidence: r.metrics.confidence,
    } as any,
    context: {
      citations: [],
      confidence: r.metrics.contextConfidence,
    } as any,
    query: r.query,
  }))

  const batchMetrics = measurer.measureBatch(
    successfulResults.map(r => ({
      answer: {
        answer: 'dummy',
        citations: Array(r.metrics.citationCount).fill(null).map((_, i) => ({
          chunk_id: i + 1,
          source: 'kb',
          url: `https://example.com/${i + 1}`,
        })),
        confidence: r.metrics.confidence,
      } as any,
      context: {
        citations: Array(r.metrics.contextChunks).fill(null).map((_, i) => ({
          id: i + 1,
          text: 'dummy',
          source: 'kb',
          url: `https://example.com/${i + 1}`,
        })),
        confidence: r.metrics.contextConfidence,
      } as any,
      query: r.query,
    }))
  )

  // Calculate averages from individual metrics
  const averageMetrics = {
    citationCoverage: successfulResults.reduce((sum, r) => sum + r.metrics.citationCoverage, 0) / successfulResults.length,
    hallucinationRate: successfulResults.reduce((sum, r) => sum + r.metrics.hallucinationRate, 0) / successfulResults.length,
    citationCount: successfulResults.reduce((sum, r) => sum + r.metrics.citationCount, 0) / successfulResults.length,
    answerLength: successfulResults.reduce((sum, r) => sum + r.metrics.answerLength, 0) / successfulResults.length,
    confidence: successfulResults.reduce((sum, r) => sum + r.metrics.confidence, 0) / successfulResults.length,
  }

  const report: BaselineReport = {
    timestamp: new Date().toISOString(),
    totalQueries: testDataset.length,
    successfulQueries: successfulResults.length,
    failedQueries: results.length - successfulResults.length,
    averageMetrics,
    summary: {
      averageHallucinationRate: averageMetrics.hallucinationRate,
      averageCitationCoverage: averageMetrics.citationCoverage,
      highHallucinationCount: successfulResults.filter(r => r.metrics.hallucinationRate > 0.2).length,
      lowCoverageCount: successfulResults.filter(r => r.metrics.citationCoverage < 0.8).length,
    },
    individualResults: results,
  }

  // Save report to file
  const reportPath = path.join(process.cwd(), 'baseline-hallucination-report.json')
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2))

  console.log('\n================================================')
  console.log('📊 Baseline Measurement Complete')
  console.log('================================================')
  console.log(`Total Queries: ${report.totalQueries}`)
  console.log(`Successful: ${report.successfulQueries}`)
  console.log(`Failed: ${report.failedQueries}`)
  console.log(`\nAverage Metrics:`)
  console.log(`  Hallucination Rate: ${(report.averageMetrics.hallucinationRate * 100).toFixed(1)}%`)
  console.log(`  Citation Coverage: ${(report.averageMetrics.citationCoverage * 100).toFixed(1)}%`)
  console.log(`  Average Citations: ${report.averageMetrics.citationCount.toFixed(1)}`)
  console.log(`  Average Answer Length: ${Math.round(report.averageMetrics.answerLength)} chars`)
  console.log(`  Average Confidence: ${(report.averageMetrics.confidence * 100).toFixed(1)}%`)
  console.log(`\nSummary:`)
  console.log(`  High Hallucination (>20%): ${report.summary.highHallucinationCount} queries`)
  console.log(`  Low Coverage (<80%): ${report.summary.lowCoverageCount} queries`)
  console.log(`\n📄 Report saved to: ${reportPath}`)
  console.log('================================================\n')

  process.exit(0)
}

// Run if executed directly
if (require.main === module) {
  measureBaseline().catch(error => {
    console.error('❌ Fatal error:', error)
    process.exit(1)
  })
}

export { measureBaseline }
