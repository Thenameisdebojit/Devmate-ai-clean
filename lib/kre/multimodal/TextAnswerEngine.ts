/**
 * Text Answer Engine
 * Converts GroundedAnswer to clean markdown with inline citations
 */

import { GroundedAnswer } from '../generation/types'
import { TextAnswer } from './types'
import { MarkdownFormatter } from './MarkdownFormatter'

export class TextAnswerEngine {
  /**
   * Generate text answer from grounded answer
   */
  generate(groundedAnswer: GroundedAnswer, query: string): TextAnswer {
    // Extract answer text
    let markdown = groundedAnswer.answer

    // Ensure citations are properly formatted in text
    markdown = this.ensureCitationMarkers(markdown, groundedAnswer.citations)

    // Add confidence indicator
    if (groundedAnswer.confidence > 0) {
      markdown += MarkdownFormatter.formatConfidence(groundedAnswer.confidence)
    }

    // Add citations section
    if (groundedAnswer.citations.length > 0) {
      markdown += MarkdownFormatter.formatCitationsSection(groundedAnswer.citations)
    }

    // Add follow-up questions
    if (groundedAnswer.followups && groundedAnswer.followups.length > 0) {
      markdown += MarkdownFormatter.formatFollowups(groundedAnswer.followups)
    }

    // Convert to HTML
    const html = MarkdownFormatter.markdownToHTML(markdown)

    return {
      markdown: markdown.trim(),
      html,
      citations: groundedAnswer.citations,
      followups: groundedAnswer.followups,
      confidence: groundedAnswer.confidence,
    }
  }

  /**
   * Ensure citation markers are present in answer text
   */
  private ensureCitationMarkers(answer: string, citations: GroundedAnswer['citations']): string {
    // Check if citations are already marked
    const hasMarkers = /\[\d+\]/.test(answer)

    if (hasMarkers || citations.length === 0) {
      return answer
    }

    // If no markers but citations exist, add them at the end of sentences
    // This is a simple heuristic - in production, you might want more sophisticated placement
    let marked = answer
    const sentences = answer.split(/([.!?]+)/)

    // Add citation markers to relevant sentences
    // For now, add all citations at the end (simple approach)
    if (citations.length > 0) {
      const citationMarkers = citations
        .map((_, index) => MarkdownFormatter.citationMarker(index + 1))
        .join(' ')
      marked = `${answer} ${citationMarkers}`
    }

    return marked
  }

  /**
   * Format answer with expandable source chips (for frontend)
   */
  formatWithSourceChips(answer: TextAnswer): {
    text: string
    sourceChips: Array<{
      id: string
      marker: string
      source: string
      url?: string
      snippet: string
    }>
  } {
    const sourceChips = answer.citations.map((citation, index) => ({
      id: `cite-${index + 1}`,
      marker: MarkdownFormatter.citationMarker(index + 1),
      source: citation.fileName || citation.url || `Source ${index + 1}`,
      url: citation.url,
      snippet: citation.snippet || '',
    }))

    return {
      text: answer.markdown,
      sourceChips,
    }
  }
}
