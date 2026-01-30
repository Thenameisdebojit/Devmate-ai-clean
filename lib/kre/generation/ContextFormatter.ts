/**
 * Context Formatter
 * Converts BuiltContext to structured input format for LLM
 */

import { BuiltContext } from '../context/types'
import { GenerationInput } from './types'

export class ContextFormatter {
  /**
   * Format BuiltContext into structured input
   */
  format(context: BuiltContext, question: string, queryType?: 'factual' | 'code' | 'explanation' | 'search' | 'mixed'): GenerationInput {
    // Extract context chunks from citations
    const contextChunks = context.citations.map((citation, index) => {
      // Find corresponding citation mapping to get full text
      const mapping = context.citationMappings.find(m => m.citationIds.includes(citation.id))
      const text = mapping?.sentence || citation.snippet

      return {
        id: index + 1, // Sequential ID for citation
        text,
        source: citation.source,
        url: citation.url,
        page: citation.page,
        fileName: citation.fileName,
      }
    })

    // If no citations, try to extract from contextText
    if (contextChunks.length === 0 && context.contextText) {
      // Split context text by citation markers
      const sections = context.contextText.split(/\n\[cite_\d+:/)
      for (let i = 0; i < sections.length; i++) {
        const section = sections[i]
        if (section.trim().length > 0) {
          const citation = context.citations[i]
          if (citation) {
            contextChunks.push({
              id: i + 1,
              text: section.split('\n[')[0].trim(),
              source: citation.source,
              url: citation.url,
              page: citation.page,
              fileName: citation.fileName,
            })
          }
        }
      }
    }

    return {
      question,
      context: contextChunks,
      queryType,
    }
  }

  /**
   * Format for display (human-readable)
   */
  formatForDisplay(context: BuiltContext): string {
    if (context.citations.length === 0) {
      return 'No context available.'
    }

    return context.citations
      .map((citation, idx) => {
        let source = ''
        if (citation.url) {
          source = citation.url
        } else if (citation.fileName) {
          source = citation.fileName
          if (citation.page) {
            source += ` (Page ${citation.page})`
          }
        } else {
          source = `Source ${idx + 1}`
        }

        return `[${idx + 1}] ${source}\n${citation.snippet}`
      })
      .join('\n\n')
  }
}
