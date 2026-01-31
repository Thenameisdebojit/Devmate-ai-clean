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
    coverage: number // Citation coverage percentage (0-1)
    uncitedSentences: string[]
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

    // Verify citation coverage
    const contextText = chunks.map(c => c.content).join(' ')
    const coverageResult = this.verifyCitationCoverage(contextText, mappings)

    // Log citation coverage
    console.log('[CitationGraph]', JSON.stringify({
      stage: 'citation_coverage',
      coverage: coverageResult.coverage.toFixed(2),
      totalSentences: coverageResult.totalSentences,
      citedSentences: coverageResult.citedSentences,
      uncitedSentences: coverageResult.uncitedSentences.length,
      timestamp: Date.now()
    }))

    if (coverageResult.coverage < 0.8) {
      console.warn(`[CitationGraph] Low citation coverage: ${(coverageResult.coverage * 100).toFixed(1)}% (target: 80%)`)
    }

    return {
      citations,
      mappings: coverageResult.filteredMappings, // Return filtered mappings (uncited sentences dropped)
      coverage: coverageResult.coverage,
      uncitedSentences: coverageResult.uncitedSentences,
    }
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
   * Verify citation coverage - ensure all sentences have citations
   */
  verifyCitationCoverage(
    contextText: string,
    mappings: CitationMapping[]
  ): {
    coverage: number // 0-1
    uncitedSentences: string[]
    totalSentences: number
    citedSentences: number
    filteredMappings: CitationMapping[] // Mappings with uncited sentences removed
  } {
    // Extract all sentences from context text
    const allSentences = contextText
      .split(/[.!?]+/)
      .map(s => s.trim())
      .filter(s => s.length > 10) // Only count meaningful sentences

    const totalSentences = allSentences.length

    if (totalSentences === 0) {
      return {
        coverage: 1.0,
        uncitedSentences: [],
        totalSentences: 0,
        citedSentences: 0,
        filteredMappings: mappings,
      }
    }

    // Get all cited sentences from mappings
    const citedSentencesSet = new Set(
      mappings.map(m => m.sentence.trim().toLowerCase())
    )

    // Find uncited sentences
    const uncitedSentences: string[] = []
    for (const sentence of allSentences) {
      const normalized = sentence.trim().toLowerCase()
      if (!citedSentencesSet.has(normalized)) {
        // Check if sentence is similar to any cited sentence (fuzzy match)
        const isSimilar = Array.from(citedSentencesSet).some(cited => {
          const similarity = this.calculateSimilarity(normalized, cited)
          return similarity > 0.8 // 80% similarity threshold
        })

        if (!isSimilar) {
          uncitedSentences.push(sentence)
        }
      }
    }

    // Calculate coverage
    const citedSentences = totalSentences - uncitedSentences.length
    const coverage = totalSentences > 0 ? citedSentences / totalSentences : 1.0

    // Filter out uncited sentences from mappings (Option A: drop for safety)
    const filteredMappings = mappings.filter(mapping => {
      const normalized = mapping.sentence.trim().toLowerCase()
      return !uncitedSentences.some(
        uncited => uncited.trim().toLowerCase() === normalized
      )
    })

    return {
      coverage,
      uncitedSentences,
      totalSentences,
      citedSentences,
      filteredMappings,
    }
  }

  /**
   * Calculate similarity between two sentences (simple word overlap)
   */
  private calculateSimilarity(sentence1: string, sentence2: string): number {
    const words1 = new Set(sentence1.toLowerCase().split(/\s+/))
    const words2 = new Set(sentence2.toLowerCase().split(/\s+/))

    const intersection = new Set([...words1].filter(x => words2.has(x)))
    const union = new Set([...words1, ...words2])

    return union.size > 0 ? intersection.size / union.size : 0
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
