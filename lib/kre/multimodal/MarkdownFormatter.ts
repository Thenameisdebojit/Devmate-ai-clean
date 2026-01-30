/**
 * Markdown Formatter Utilities
 */

import { CitationReference } from '../generation/types'

export class MarkdownFormatter {
  /**
   * Format citation marker
   */
  static citationMarker(index: number): string {
    return `[${index}]`
  }

  /**
   * Format citation reference
   */
  static formatCitation(citation: CitationReference, index: number): string {
    let source = ''
    if (citation.url) {
      source = citation.url
    } else if (citation.fileName) {
      source = citation.fileName
      if (citation.page) {
        source += ` (Page ${citation.page})`
      }
    } else {
      source = `Source ${index}`
    }

    return `[${index}] ${source}`
  }

  /**
   * Format citations section
   */
  static formatCitationsSection(citations: CitationReference[]): string {
    if (citations.length === 0) {
      return ''
    }

    const citationList = citations
      .map((citation, index) => {
        const marker = this.citationMarker(index + 1)
        let source = ''
        if (citation.url) {
          source = `[${citation.url}](${citation.url})`
        } else if (citation.fileName) {
          source = citation.fileName
          if (citation.page) {
            source += ` (Page ${citation.page})`
          }
        } else {
          source = `Source ${index + 1}`
        }

        return `${marker} ${source}`
      })
      .join('\n')

    return `\n\n## References\n\n${citationList}`
  }

  /**
   * Format follow-up questions
   */
  static formatFollowups(followups?: string[]): string {
    if (!followups || followups.length === 0) {
      return ''
    }

    const questions = followups.map(q => `- ${q}`).join('\n')
    return `\n\n## Follow-up Questions\n\n${questions}`
  }

  /**
   * Format confidence indicator
   */
  static formatConfidence(confidence: number): string {
    const percentage = Math.round(confidence * 100)
    const emoji = confidence >= 0.8 ? '✅' : confidence >= 0.6 ? '⚠️' : '❓'
    return `\n\n---\n\n*Confidence: ${percentage}% ${emoji}*`
  }

  /**
   * Convert markdown to HTML (simple conversion)
   */
  static markdownToHTML(markdown: string): string {
    // Simple markdown to HTML conversion
    let html = markdown

    // Headers
    html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>')
    html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>')
    html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>')

    // Bold
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')

    // Italic
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>')

    // Links
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')

    // Citations [1], [2], etc.
    html = html.replace(/\[(\d+)\]/g, '<sup><a href="#cite-$1">[$1]</a></sup>')

    // Line breaks
    html = html.replace(/\n\n/g, '</p><p>')
    html = html.replace(/\n/g, '<br>')
    html = `<p>${html}</p>`

    return html
  }
}
