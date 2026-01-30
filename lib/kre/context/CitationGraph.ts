/**
 * Citation Graph
 * Maps sentences to sources (URL/Page/Image) for traceability
 */

import { ContextChunk } from '../ContextChunk'
import { Citation, CitationMapping } from './types'

export class CitationGraph {
  /**
   * Build citation graph from chunks
   */
  build(chunks: ContextChunk[]): {
    citations: Citation[]
    mappings: CitationMapping[]
  } {
    const citations: Citation[] = []
    const citationMap = new Map<string, Citation>() // chunkId -> Citation

    // Create citations for each chunk
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i]
      const citationId = `cite_${i + 1}`
      const chunkId = this.getChunkId(chunk, i)

      const citation: Citation = {
        id: citationId,
        source: chunk.source,
        url: chunk.url,
        fileName: chunk.metadata.fileName,
        page: chunk.page || chunk.metadata.pageNumber,
        lineNumber: chunk.metadata.lineNumber,
        imageUrl: chunk.metadata.imageUrl,
        snippet: this.extractSnippet(chunk.content),
        confidence: chunk.confidence,
      }

      citations.push(citation)
      citationMap.set(chunkId, citation)
    }

    // Build sentence-to-citation mappings
    const mappings = this.buildMappings(chunks, citationMap)

    return { citations, mappings }
  }

  /**
   * Build sentence-to-citation mappings
   */
  private buildMappings(
    chunks: ContextChunk[],
    citationMap: Map<string, Citation>
  ): CitationMapping[] {
    const mappings: CitationMapping[] = []
    let globalIndex = 0

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i]
      const chunkId = this.getChunkId(chunk, i)
      const citation = citationMap.get(chunkId)

      if (!citation) continue

      // Split chunk into sentences
      const sentences = chunk.content.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 0)

      for (const sentence of sentences) {
        if (sentence.length < 10) continue // Skip very short sentences

        mappings.push({
          sentence,
          citationIds: [citation.id],
          startIndex: globalIndex,
          endIndex: globalIndex + sentence.length,
        })

        globalIndex += sentence.length + 1 // +1 for punctuation
      }
    }

    return mappings
  }

  /**
   * Extract snippet from content (for citation display)
   */
  private extractSnippet(content: string, maxLength: number = 150): string {
    if (content.length <= maxLength) {
      return content
    }

    // Try to extract a meaningful snippet (prefer first sentence)
    const firstSentence = content.split(/[.!?]+/)[0].trim()
    if (firstSentence.length > 0 && firstSentence.length <= maxLength) {
      return firstSentence + '...'
    }

    // Otherwise, truncate
    return content.substring(0, maxLength) + '...'
  }

  /**
   * Get unique ID for chunk
   */
  private getChunkId(chunk: ContextChunk, index: number): string {
    return (
      chunk.url ||
      chunk.metadata.chunkId ||
      chunk.metadata.filePath ||
      `chunk_${index}`
    )
  }

  /**
   * Format citations for display
   */
  formatCitations(citations: Citation[]): string {
    return citations
      .map((cite, idx) => {
        let source = ''
        if (cite.url) {
          source = cite.url
        } else if (cite.fileName) {
          source = cite.fileName
          if (cite.page) {
            source += ` (Page ${cite.page})`
          }
        } else {
          source = `Source ${idx + 1}`
        }

        return `[${idx + 1}] ${source}`
      })
      .join('\n')
  }
}
