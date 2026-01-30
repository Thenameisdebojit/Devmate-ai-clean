/**
 * Output Validator
 * Validates LLM output against strict schema and verifies citations
 */

import { GroundedAnswer, CitationReference, ValidationResult, GenerationInput } from './types'

export class OutputValidator {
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

      // Validate structure
      const structureError = this.validateStructure(parsed)
      if (structureError) {
        return { valid: false, error: structureError }
      }

      const answer: GroundedAnswer = {
        answer: parsed.answer || '',
        citations: parsed.citations || [],
        confidence: parsed.confidence ?? 0,
        followups: parsed.followups,
      }

      // Validate citations exist in context
      const citationError = this.validateCitations(answer.citations, input)
      if (citationError) {
        return { valid: false, error: citationError }
      }

      // Validate confidence range
      if (answer.confidence < 0 || answer.confidence > 1) {
        return { valid: false, error: `Confidence must be between 0 and 1, got ${answer.confidence}` }
      }

      // Validate answer is not empty (unless confidence is 0)
      if (answer.answer.trim().length === 0 && answer.confidence > 0) {
        return { valid: false, error: 'Answer cannot be empty when confidence > 0' }
      }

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
}
