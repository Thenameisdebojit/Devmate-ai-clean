/**
 * Claim Extractor
 * Extracts factual claims from generated answers
 */

export class ClaimExtractor {
  /**
   * Extract factual claims from answer text
   */
  extract(answer: string): string[] {
    // Split into sentences
    const sentences = answer
      .split(/[.!?]+/)
      .map(s => s.trim())
      .filter(s => s.length > 10) // Only meaningful sentences

    // Filter for factual claims (heuristic: contains numbers, dates, or specific facts)
    const claims = sentences.filter(sentence => {
      // Contains numbers or dates
      const hasNumbers = /\d+/.test(sentence)
      // Contains specific entities (capitalized words)
      const hasEntities = /[A-Z][a-z]+/.test(sentence)
      // Not a question
      const isNotQuestion = !sentence.endsWith('?')
      // Not a disclaimer
      const isNotDisclaimer = !sentence.toLowerCase().includes('warning') &&
        !sentence.toLowerCase().includes('disclaimer') &&
        !sentence.toLowerCase().includes('may not')

      return (hasNumbers || hasEntities) && isNotQuestion && isNotDisclaimer
    })

    return claims
  }
}
