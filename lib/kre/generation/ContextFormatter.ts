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
      let text = mapping?.sentence || citation.snippet

      // CRITICAL FIX: If text is empty, use fallbacks
      if (!text || text.trim().length === 0) {
        text = citation.url || citation.fileName || `Source ${index + 1}`
        console.warn(`[ContextFormatter] Citation ${index + 1} has empty snippet, using fallback: ${text}`)
      }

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

    // CRITICAL FIX: Ensure we have at least some context
    if (contextChunks.length === 0) {
      console.warn('[ContextFormatter] No context chunks available, creating minimal context')
      // If we have web sources, create minimal context
      if (context.sources && context.sources.web > 0) {
        contextChunks.push({
          id: 1,
          text: `Web search results for: ${question}`,
          source: 'web',
        })
      } else if (context.sources && (context.sources.kb > 0 || context.sources.workspace > 0)) {
        contextChunks.push({
          id: 1,
          text: `Information about: ${question}`,
          source: 'kb',
        })
      } else {
        // Last resort: create minimal context from question
        contextChunks.push({
          id: 1,
          text: `Information about: ${question}`,
          source: 'web',
        })
      }
    }
    
    // CRITICAL FIX: Ensure all contextChunks have non-empty text
    const validChunks = contextChunks.filter(chunk => chunk.text && chunk.text.trim().length > 0)
    if (validChunks.length < contextChunks.length) {
      console.warn(`[ContextFormatter] Filtered ${contextChunks.length - validChunks.length} chunks with empty text`)
    }
    
    // If all chunks were filtered, use fallback
    if (validChunks.length === 0 && contextChunks.length > 0) {
      console.warn('[ContextFormatter] All chunks have empty text, using URLs as fallback')
      validChunks.push(...contextChunks.map((chunk, idx) => ({
        ...chunk,
        text: chunk.url || chunk.fileName || `Source ${idx + 1}`,
      })))
    }

    return {
      question,
      context: validChunks.length > 0 ? validChunks : contextChunks, // Use valid chunks or original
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
