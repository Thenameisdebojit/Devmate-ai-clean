/**
 * Hallucination Measurer
 * Measures hallucination rate, citation coverage, and other quality metrics
 */

import { GroundedAnswer } from '../generation/types'
import { BuiltContext } from '../context/types'
import { HallucinationGuard } from '../generation/HallucinationGuard'
import { ContextChunk } from '../types'

export interface HallucinationMetrics {
  // Citation coverage
  citationCoverage: number // 0-1, percentage of sentences with citations
  uncitedSentences: string[]
  totalSentences: number
  
  // Hallucination rate
  hallucinationRate: number // 0-1, percentage of uncited sentences
  
  // Citation quality
  citationCount: number
  citationMarkerCount: number
  citationMismatch: boolean // true if citation markers don't match citations array
  
  // Answer quality
  answerLength: number
  confidence: number
  
  // Context quality
  contextChunks: number
  contextConfidence: number
  
  // Timestamp
  timestamp: number
}

export class HallucinationMeasurer {
  private guard: HallucinationGuard

  constructor() {
    this.guard = new HallucinationGuard()
  }

  /**
   * Measure hallucination metrics for an answer
   */
  measure(
    answer: GroundedAnswer,
    context: BuiltContext,
    query: string
  ): HallucinationMetrics {
    // Get sentence-level citation verification
    const sentenceCheck = this.guard.verifySentenceCitations(answer, context)

    // Count citation markers in answer text
    const citationMarkers = (answer.answer.match(/\[\d+\]/g) || []).length
    const uniqueCitationIds = new Set(
      (answer.answer.match(/\[(\d+)\]/g) || []).map(m => parseInt(m.replace(/[\[\]]/g, '')))
    )

    // Check for citation mismatch
    const citationMismatch = uniqueCitationIds.size !== answer.citations.length ||
      !answer.citations.every(c => uniqueCitationIds.has(c.chunk_id))

    // Calculate metrics
    const metrics: HallucinationMetrics = {
      citationCoverage: sentenceCheck.coverage,
      uncitedSentences: sentenceCheck.uncitedSentences,
      totalSentences: sentenceCheck.totalSentences,
      hallucinationRate: sentenceCheck.hallucinationRate,
      citationCount: answer.citations.length,
      citationMarkerCount: citationMarkers,
      citationMismatch,
      answerLength: answer.answer.length,
      confidence: answer.confidence,
      contextChunks: context.citations?.length || 0,
      contextConfidence: context.confidence || 0,
      timestamp: Date.now(),
    }

    return metrics
  }

  /**
   * Measure metrics for multiple answers (batch)
   */
  measureBatch(
    answers: Array<{
      answer: GroundedAnswer
      context: BuiltContext
      query: string
    }>
  ): {
    averageMetrics: HallucinationMetrics
    individualMetrics: HallucinationMetrics[]
    summary: {
      averageHallucinationRate: number
      averageCitationCoverage: number
      totalAnswers: number
      highHallucinationCount: number // hallucinationRate > 0.2
      lowCoverageCount: number // citationCoverage < 0.8
    }
  } {
    const individualMetrics = answers.map(({ answer, context, query }) =>
      this.measure(answer, context, query)
    )

    // Calculate averages
    const averageMetrics: HallucinationMetrics = {
      citationCoverage: individualMetrics.reduce((sum, m) => sum + m.citationCoverage, 0) / individualMetrics.length,
      uncitedSentences: [],
      totalSentences: Math.round(individualMetrics.reduce((sum, m) => sum + m.totalSentences, 0) / individualMetrics.length),
      hallucinationRate: individualMetrics.reduce((sum, m) => sum + m.hallucinationRate, 0) / individualMetrics.length,
      citationCount: Math.round(individualMetrics.reduce((sum, m) => sum + m.citationCount, 0) / individualMetrics.length),
      citationMarkerCount: Math.round(individualMetrics.reduce((sum, m) => sum + m.citationMarkerCount, 0) / individualMetrics.length),
      citationMismatch: individualMetrics.some(m => m.citationMismatch),
      answerLength: Math.round(individualMetrics.reduce((sum, m) => sum + m.answerLength, 0) / individualMetrics.length),
      confidence: individualMetrics.reduce((sum, m) => sum + m.confidence, 0) / individualMetrics.length,
      contextChunks: Math.round(individualMetrics.reduce((sum, m) => sum + m.contextChunks, 0) / individualMetrics.length),
      contextConfidence: individualMetrics.reduce((sum, m) => sum + m.contextConfidence, 0) / individualMetrics.length,
      timestamp: Date.now(),
    }

    const summary = {
      averageHallucinationRate: averageMetrics.hallucinationRate,
      averageCitationCoverage: averageMetrics.citationCoverage,
      totalAnswers: individualMetrics.length,
      highHallucinationCount: individualMetrics.filter(m => m.hallucinationRate > 0.2).length,
      lowCoverageCount: individualMetrics.filter(m => m.citationCoverage < 0.8).length,
    }

    return {
      averageMetrics,
      individualMetrics,
      summary,
    }
  }

  /**
   * Compare metrics (e.g., before/after Phase 2 improvements)
   */
  compare(
    baseline: HallucinationMetrics,
    current: HallucinationMetrics
  ): {
    hallucinationRateChange: number // positive = improvement (decrease in hallucination)
    citationCoverageChange: number // positive = improvement (increase in coverage)
    improvement: boolean
  } {
    const hallucinationRateChange = baseline.hallucinationRate - current.hallucinationRate
    const citationCoverageChange = current.citationCoverage - baseline.citationCoverage
    const improvement = hallucinationRateChange > 0 && citationCoverageChange > 0

    return {
      hallucinationRateChange,
      citationCoverageChange,
      improvement,
    }
  }
}
