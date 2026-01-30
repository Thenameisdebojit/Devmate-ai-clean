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
   */
  checkContext(context: BuiltContext): GuardResult {
    if (!context || !context.contextText || context.contextText.trim().length === 0) {
      return {
        safe: false,
        reason: 'No context provided',
        action: 'fallback', // Allow fallback instead of reject
        fallbackAllowed: true,
      }
    }
    
    if (!context.citations || context.citations.length === 0) {
      return {
        safe: false,
        reason: 'No citations provided',
        action: 'fallback', // Allow fallback instead of reject
        fallbackAllowed: true,
      }
    }

    if (context.confidence < 0.3) {
      return {
        safe: false,
        reason: 'Context confidence too low',
        action: 'fallback', // Allow fallback instead of reject
        fallbackAllowed: true,
      }
    }

    return { safe: true, fallbackAllowed: false }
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
   * Get fallback answer (uses LLM knowledge with transparency)
   */
  getFallbackAnswer(): GroundedAnswer {
    return {
      answer: '⚠️ **Limited Sources** - This answer uses AI knowledge. For verified sources, configure web search APIs (TAVILY_API_KEY or BRAVE_API_KEY).',
      citations: [],
      confidence: 0.65, // Medium confidence for fallback
      followups: [],
      metadata: {
        fallbackUsed: true,
        fallbackReason: 'No retrieved sources available',
      },
    }
  }
}
