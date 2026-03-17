/**
 * Hallucination Guard
 * Safety checks to prevent ungrounded claims
 */

import { GroundedAnswer, GenerationInput } from './types'
import { BuiltContext } from '../context/types'
import { OutputValidator } from './OutputValidator'

export interface GuardResult {
  safe: boolean
  reason?: string
  action?: 'reject' | 'retry' | 'flag' | 'fallback'
  fallbackAllowed?: boolean
}

export class HallucinationGuard {
  private validator: OutputValidator
  private minConfidence: number = 0.6

  constructor() {
    this.validator = new OutputValidator()
  }

  /**
   * Check if context is sufficient
   * RELAXED: Allow generation if we have web sources OR citations OR context text
   */
  checkContext(context: BuiltContext): GuardResult {
    if (!context) {
      return {
        safe: false,
        reason: 'No context provided',
        action: 'fallback',
        fallbackAllowed: true,
      }
    }

    // Check for any usable context indicators
    const hasWebSources = context.sources && context.sources.web > 0
    const hasCitations = context.citations && context.citations.length > 0
    const hasContextText = context.contextText && context.contextText.trim().length > 50
    const hasKBSources = context.sources && (context.sources.kb > 0 || context.sources.workspace > 0)
    
    // Allow generation if we have ANY of these indicators
    if (hasWebSources || hasCitations || hasContextText || hasKBSources) {
      console.log('[HallucinationGuard] Context sufficient:', {
        hasWebSources,
        hasCitations,
        hasContextText: hasContextText,
        hasKBSources,
        confidence: context.confidence,
      })
      return { 
        safe: true, 
        fallbackAllowed: true, // Allow fallback as backup
        action: 'proceed'
      }
    }

    // Only reject if truly empty
    console.warn('[HallucinationGuard] Context insufficient:', {
      contextTextLength: context.contextText?.length || 0,
      citationsCount: context.citations?.length || 0,
      sources: context.sources,
    })
    return { 
      safe: false, 
      reason: 'No usable context (no web sources, citations, or context text)',
      action: 'fallback',
      fallbackAllowed: true 
    }
  }

  /**
   * Verify sentence-level citation coverage
   */
  verifySentenceCitations(
    answer: GroundedAnswer,
    context: BuiltContext
  ): {
    coverage: number // 0-1
    uncitedSentences: string[]
    hallucinationRate: number // 0-1
    totalSentences: number
  } {
    // Split answer into sentences
    const sentences = answer.answer
      .split(/[.!?]+/)
      .map(s => s.trim())
      .filter(s => s.length > 10) // Only meaningful sentences

    if (sentences.length === 0) {
      return {
        coverage: 1.0,
        uncitedSentences: [],
        hallucinationRate: 0,
        totalSentences: 0,
      }
    }

    // Check each sentence for citations
    const uncitedSentences: string[] = []
    for (const sentence of sentences) {
      // Skip if it's a "not found" sentence
      if (sentence.toLowerCase().includes('not found') || 
          sentence.toLowerCase().includes('not in the provided')) {
        continue
      }

      // Check for citation markers
      const hasCitation = /\[\d+\]/.test(sentence)
      if (!hasCitation) {
        uncitedSentences.push(sentence)
      }
    }

    const totalSentences = sentences.length
    const citedSentences = totalSentences - uncitedSentences.length
    const coverage = totalSentences > 0 ? citedSentences / totalSentences : 1.0
    const hallucinationRate = totalSentences > 0 ? uncitedSentences.length / totalSentences : 0

    // Log if hallucination rate is high
    if (hallucinationRate > 0.1) {
      console.warn(`[HallucinationGuard] High hallucination rate: ${(hallucinationRate * 100).toFixed(1)}% (${uncitedSentences.length} uncited out of ${totalSentences} sentences)`)
    }

    return {
      coverage,
      uncitedSentences,
      hallucinationRate,
      totalSentences,
    }
  }

  /**
   * Validate answer for hallucinations
   */
  validateAnswer(
    answer: GroundedAnswer,
    input: GenerationInput,
    context: BuiltContext
  ): GuardResult {
    // Check 1: No context = must be "not found"
    if (input.context.length === 0) {
      if (!this.validator.isNotFound(answer)) {
        return {
          safe: false,
          reason: 'Answer provided when no context available',
          action: 'reject',
        }
      }
      return { safe: true }
    }

    // Check 2: Confidence threshold
    if (answer.confidence < this.minConfidence && !this.validator.isNotFound(answer)) {
      return {
        safe: false,
        reason: `Confidence ${answer.confidence} below threshold ${this.minConfidence}`,
        action: 'flag',
      }
    }

    // Check 3: Citations required for factual claims
    if (answer.citations.length === 0 && !this.validator.isNotFound(answer)) {
      return {
        safe: false,
        reason: 'No citations provided for factual answer',
        action: 'retry',
      }
    }

    // Check 4: Verify citation markers match citations
    const markerCheck = this.validator.verifyCitationMarkers(answer)
    if (!markerCheck.valid) {
      return {
        safe: false,
        reason: `Citation markers [${markerCheck.missing.join(', ')}] missing from citations array`,
        action: 'retry',
      }
    }

    // Check 5: Answer mentions sources not in context (heuristic)
    const suspiciousPhrases = this.detectSuspiciousPhrases(answer.answer, input)
    if (suspiciousPhrases.length > 0) {
      return {
        safe: false,
        reason: `Potentially ungrounded phrases: ${suspiciousPhrases.join(', ')}`,
        action: 'flag',
      }
    }

    // Check 6: Answer is "not found" but context exists
    if (this.validator.isNotFound(answer) && input.context.length > 0 && context.confidence > 0.5) {
      // This might be legitimate, but flag for review
      return {
        safe: true,
        reason: 'Answer is "not found" despite available context',
        action: 'flag',
      }
    }

    // Check 7: Sentence-level citation verification
    const sentenceCheck = this.verifySentenceCitations(answer, context)
    
    if (sentenceCheck.hallucinationRate > 0.1) {
      // Log hallucination metrics
      console.log('[HallucinationGuard]', JSON.stringify({
        stage: 'hallucination_check',
        coverage: sentenceCheck.coverage.toFixed(2),
        uncitedSentences: sentenceCheck.uncitedSentences.length,
        totalSentences: sentenceCheck.totalSentences,
        hallucinationRate: sentenceCheck.hallucinationRate.toFixed(2),
        action: 'dropped_uncited',
        timestamp: Date.now()
      }))

      // Drop uncited sentences (Option A: safer)
      if (sentenceCheck.uncitedSentences.length > 0) {
        let cleanedAnswer = answer.answer
        for (const uncited of sentenceCheck.uncitedSentences) {
          // Remove uncited sentence (simple heuristic)
          cleanedAnswer = cleanedAnswer.replace(uncited, '').replace(/\s+/g, ' ').trim()
        }
        answer.answer = cleanedAnswer

        return {
          safe: true,
          reason: `Dropped ${sentenceCheck.uncitedSentences.length} uncited sentences (hallucination rate: ${(sentenceCheck.hallucinationRate * 100).toFixed(1)}%)`,
          action: 'flag',
        }
      }
    }

    return { safe: true }
  }

  /**
   * Detect suspicious phrases that might indicate hallucination
   */
  private detectSuspiciousPhrases(answer: string, input: GenerationInput): string[] {
    const suspicious: string[] = []

    // Check for claims about specific sources not in context
    const mentionedUrls = answer.match(/https?:\/\/[^\s]+/g) || []
    const contextUrls = new Set(input.context.map(c => c.url).filter(Boolean))

    for (const url of mentionedUrls) {
      if (!contextUrls.has(url)) {
        suspicious.push(`Mentioned URL not in context: ${url}`)
      }
    }

    // Check for specific dates/numbers that might be made up
    // (This is a simple heuristic - could be improved)
    const specificDates = answer.match(/\d{4}-\d{2}-\d{2}/g) || []
    const contextText = input.context.map(c => c.text).join(' ')
    for (const date of specificDates) {
      if (!contextText.includes(date)) {
        suspicious.push(`Specific date not in context: ${date}`)
      }
    }

    return suspicious
  }

  /**
   * Check if answer can be generated safely
   */
  canGenerate(context: BuiltContext): boolean {
    const contextCheck = this.checkContext(context)
    return contextCheck.safe
  }

  /**
   * Get safe default answer when context is insufficient
   */
  getSafeDefaultAnswer(): GroundedAnswer {
    return {
      answer: 'Not found in the provided sources.',
      citations: [],
      confidence: 0.0,
      followups: [],
      metadata: {
        fallbackUsed: false,
      },
    }
  }

  /**
   * Get fallback answer
   * Returns retrieval-only response if confidence < 0.5, otherwise uses LLM knowledge with transparency
   */
  getFallbackAnswer(context?: BuiltContext, confidence?: number): GroundedAnswer {
    const finalConfidence = confidence ?? 0.65

    // If confidence is very low (< 0.5), return retrieval-only response
    if (finalConfidence < 0.5 && context && context.citations.length > 0) {
      // Build sources list from context
      const sourcesList = context.citations
        .map((citation, index) => {
          const source = citation.url || citation.fileName || `Source ${index + 1}`
          return `- ${source}`
        })
        .join('\n')

      return {
        answer: `**Sources Found**\n\nI found ${context.citations.length} relevant source(s) for your query, but I cannot generate a confident answer based on them. Here are the sources:\n\n${sourcesList}\n\nPlease review these sources directly for the information you need.`,
        citations: context.citations.map((citation, index) => ({
          chunk_id: index,
          source: citation.source || 'unknown',
          url: citation.url,
          fileName: citation.fileName,
        })),
        confidence: finalConfidence,
        followups: [],
        metadata: {
          fallbackUsed: true,
          fallbackReason: 'Low confidence - retrieval-only mode',
          retrievalOnly: true,
        },
      }
    }

    // Standard fallback with LLM knowledge
    return {
      answer: '⚠️ **Limited Sources** - This answer uses AI knowledge. For verified sources, configure web search APIs (TAVILY_API_KEY or BRAVE_API_KEY).',
      citations: context?.citations.map((citation, index) => ({
        chunk_id: index,
        source: citation.source || 'unknown',
        url: citation.url,
        fileName: citation.fileName,
      })) || [],
      confidence: finalConfidence,
      followups: [],
      metadata: {
        fallbackUsed: true,
        fallbackReason: 'No retrieved sources available',
      },
    }
  }
}
