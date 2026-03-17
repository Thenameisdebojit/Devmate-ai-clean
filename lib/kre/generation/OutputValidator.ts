/**
 * Output Validator
 * Validates LLM output against strict schema and verifies citations
 */

import { GroundedAnswer, CitationReference, ValidationResult, GenerationInput } from './types'
import { BuiltContext } from '../context/types'

export class OutputValidator {
  /**
   * Validate answer structure (summary + bullets + citations)
   */
  validateAnswerStructure(answer: string): {
    valid: boolean
    errors: string[]
    structure: {
      hasSummary: boolean
      hasBullets: boolean
      hasCitations: boolean
      isTooVerbose: boolean
    }
  } {
    const errors: string[] = []
    const structure = {
      hasSummary: false,
      hasBullets: false,
      hasCitations: false,
      isTooVerbose: false,
    }

    // Check for summary (first 1-2 sentences)
    const sentences = answer.split(/[.!?]+/).filter(s => s.trim().length > 0)
    if (sentences.length >= 1) {
      structure.hasSummary = true
    } else {
      errors.push('Missing summary (first 1-2 sentences)')
    }

    // Check for bullet points or numbered list
    const hasBullets = /[•\-\*]|^\d+\./m.test(answer)
    const hasNumberedList = /^\d+\./m.test(answer)
    structure.hasBullets = hasBullets || hasNumberedList
    if (!structure.hasBullets && sentences.length > 3) {
      errors.push('Missing bullet points or numbered list for explanations')
    }

    // Check for citations
    const hasCitations = /\[\d+\]/.test(answer)
    structure.hasCitations = hasCitations
    if (!hasCitations && !answer.toLowerCase().includes('not found')) {
      errors.push('Missing inline citations [1], [2], etc.')
    }

    // Check if too verbose
    structure.isTooVerbose = answer.length > 2000
    if (structure.isTooVerbose) {
      errors.push('Answer is too verbose (> 2000 chars)')
    }

    return {
      valid: errors.length === 0,
      errors,
      structure,
    }
  }

  /**
   * Validate and parse LLM output
   */
  validate(
    rawOutput: string,
    input: GenerationInput
  ): ValidationResult {
    try {
      // Try to extract JSON from output (handle markdown code blocks)
      const jsonMatch = rawOutput.match(/```json\s*([\s\S]*?)\s*```/) || rawOutput.match(/\{[\s\S]*\}/)
      const jsonText = jsonMatch ? (jsonMatch[1] || jsonMatch[0]) : rawOutput

      // Parse JSON
      const parsed = JSON.parse(jsonText.trim())
      
      console.log('[OutputValidator]', JSON.stringify({
        stage: 'validation',
        hasJson: !!jsonMatch,
        outputLength: rawOutput.length,
        timestamp: Date.now()
      }))

      // Validate structure
      const structureError = this.validateStructure(parsed)
      if (structureError) {
        console.log('[OutputValidator]', JSON.stringify({
          stage: 'validation_failed',
          reason: 'structure',
          error: structureError,
          timestamp: Date.now()
        }))
        return { valid: false, error: structureError }
      }

      const rawAnswer: GroundedAnswer = {
        answer: parsed.answer || '',
        citations: parsed.citations || [],
        confidence: parsed.confidence ?? 0,
        followups: parsed.followups,
      }

      // Validate citations exist in context
      const citationError = this.validateCitations(rawAnswer.citations, input)
      if (citationError) {
        console.log('[OutputValidator]', JSON.stringify({
          stage: 'validation_failed',
          reason: 'citations',
          error: citationError,
          timestamp: Date.now()
        }))
        return { valid: false, error: citationError }
      }

      // Validate raw confidence range
      if (rawAnswer.confidence < 0 || rawAnswer.confidence > 1) {
        const error = `Confidence must be between 0 and 1, got ${rawAnswer.confidence}`
        console.log('[OutputValidator]', JSON.stringify({
          stage: 'validation_failed',
          reason: 'confidence_range',
          error,
          timestamp: Date.now()
        }))
        return { valid: false, error }
      }

      // Validate answer is not empty (unless confidence is 0)
      if (rawAnswer.answer.trim().length === 0 && rawAnswer.confidence > 0) {
        const error = 'Answer cannot be empty when confidence > 0'
        console.log('[OutputValidator]', JSON.stringify({
          stage: 'validation_failed',
          reason: 'empty_answer',
          error,
          timestamp: Date.now()
        }))
        return { valid: false, error }
      }

      // CRITICAL FIX: Relax structure validation - only check if answer has content
      // Don't require strict structure if answer has meaningful content
      if (!this.isNotFound(rawAnswer)) {
        const structureCheck = this.validateAnswerStructure(rawAnswer.answer)
        
        // Only fail if answer is truly empty or has no citations AND is not a "not found" response
        if (rawAnswer.answer.trim().length === 0) {
          return { 
            valid: false, 
            error: 'Answer is empty' 
          }
        }
        
        // Warn but don't fail if structure is imperfect but answer has content
        if (!structureCheck.valid && rawAnswer.answer.trim().length > 50) {
          console.warn('[OutputValidator] Structure validation warnings (non-fatal):', structureCheck.errors)
          // Continue - answer has content, structure is acceptable
        } else if (structureCheck.valid) {
          console.log('[OutputValidator]', JSON.stringify({
            stage: 'structure_validation_success',
            structure: structureCheck.structure,
            timestamp: Date.now()
          }))
        }
      }

      // Note: Confidence calibration will be done in GroundedGenerator after context is available
      // For now, return raw answer
      const answer = rawAnswer

      console.log('[OutputValidator]', JSON.stringify({
        stage: 'validation_success',
        answerLength: answer.answer.length,
        citationsCount: answer.citations.length,
        rawConfidence: answer.confidence,
        timestamp: Date.now()
      }))

      return { valid: true, parsed: answer }
    } catch (error: any) {
      return {
        valid: false,
        error: `JSON parsing failed: ${error.message}`,
      }
    }
  }

  /**
   * Validate output structure
   */
  private validateStructure(parsed: any): string | null {
    if (!parsed || typeof parsed !== 'object') {
      return 'Output must be a JSON object'
    }

    if (typeof parsed.answer !== 'string') {
      return 'Missing or invalid "answer" field (must be string)'
    }

    if (!Array.isArray(parsed.citations)) {
      return 'Missing or invalid "citations" field (must be array)'
    }

    // Validate citation structure
    for (const citation of parsed.citations) {
      if (typeof citation.chunk_id !== 'number') {
        return 'Citation must have numeric "chunk_id" field'
      }
      if (typeof citation.source !== 'string') {
        return 'Citation must have "source" field'
      }
    }

    if (typeof parsed.confidence !== 'number') {
      return 'Missing or invalid "confidence" field (must be number)'
    }

    return null
  }

  /**
   * Validate citations exist in context
   */
  private validateCitations(citations: CitationReference[], input: GenerationInput): string | null {
    const contextIds = new Set(input.context.map(c => c.id))

    for (const citation of citations) {
      if (!contextIds.has(citation.chunk_id)) {
        return `Citation references non-existent chunk_id: ${citation.chunk_id}`
      }
    }

    return null
  }

  /**
   * Check if answer indicates "not found"
   */
  isNotFound(answer: GroundedAnswer): boolean {
    const notFoundPhrases = [
      'not found',
      'not in the provided',
      'not available',
      'insufficient information',
      'cannot be determined',
      'no information',
    ]

    const answerLower = answer.answer.toLowerCase()
    return (
      answer.confidence === 0 ||
      notFoundPhrases.some(phrase => answerLower.includes(phrase)) ||
      answer.citations.length === 0
    )
  }

  /**
   * Extract citations from answer text (for verification)
   */
  extractCitationMarkers(answer: string): number[] {
    // Extract [1], [2], etc. from answer text
    const matches = answer.match(/\[(\d+)\]/g)
    if (!matches) return []

    return matches
      .map(m => parseInt(m.replace(/[\[\]]/g, '')))
      .filter(id => !isNaN(id))
  }

  /**
   * Verify all citation markers in answer have corresponding citations
   */
  verifyCitationMarkers(answer: GroundedAnswer): { valid: boolean; missing: number[] } {
    const markers = this.extractCitationMarkers(answer.answer)
    const citedIds = new Set(answer.citations.map(c => c.chunk_id))

    const missing = markers.filter(id => !citedIds.has(id))

    return {
      valid: missing.length === 0,
      missing,
    }
  }

  /**
   * Calibrate confidence based on multiple signals
   */
  calibrateConfidence(
    rawConfidence: number,
    context: BuiltContext,
    answer: GroundedAnswer,
    input: GenerationInput
  ): { calibrated: number; disclaimerAdded: boolean; breakdown: any } {
    // Calculate citation coverage
    const sentences = answer.answer.split(/[.!?]+/).filter(s => s.trim().length > 10)
    const citationMarkers = this.extractCitationMarkers(answer.answer)
    const citationCoverage = sentences.length > 0 
      ? Math.min(1, citationMarkers.length / sentences.length)
      : 0

    // Calculate answer length ratio
    const answerLengthRatio = context.contextText.length > 0
      ? Math.min(1, (answer.answer.length / context.contextText.length) * 2)
      : 0.5

    // Fallback penalty
    const fallbackPenalty = answer.metadata?.fallbackUsed ? 0.8 : 1.0

    // Context quality (from Phase 2)
    const contextQuality = context.qualityScore || 0.5

    // Calibrate confidence
    const calibrated =
      (rawConfidence * 0.3) +           // LLM's own confidence (30%)
      (contextQuality * 0.3) +          // Context quality (30%)
      (citationCoverage * 0.2) +        // Citation coverage (20%)
      (answerLengthRatio * 0.1) +        // Answer vs context ratio (10%)
      (fallbackPenalty * 0.1)           // Fallback usage penalty (10%)

    // Normalize to 0-1
    const normalized = Math.max(0, Math.min(1, calibrated))

    // Auto-add disclaimer if confidence < 0.4
    let disclaimerAdded = false
    if (normalized < 0.4 && !answer.answer.includes('⚠️')) {
      answer.answer = `⚠️ **Low Confidence** - This answer is based on limited sources.\n\n${answer.answer}`
      disclaimerAdded = true
    }

    const breakdown = {
      rawConfidence,
      calibratedConfidence: normalized,
      contextQuality,
      citationCoverage,
      answerLengthRatio,
      fallbackPenalty,
      disclaimerAdded,
    }

    console.log('[OutputValidator]', JSON.stringify({
      stage: 'confidence_calibration',
      ...breakdown,
      timestamp: Date.now()
    }))

    return {
      calibrated: normalized,
      disclaimerAdded,
      breakdown,
    }
  }
}
