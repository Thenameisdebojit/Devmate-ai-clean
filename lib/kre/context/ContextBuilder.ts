/**
 * Context Builder - The Brain
 * Orchestrates deduplication, credibility filtering, reranking, packing, and citation graph
 */

import { ContextChunk } from '../ContextChunk'
import { NormalizedQuery, BuiltContext } from '../types'
import { Deduplicator } from './Deduplicator'
import { CredibilityFilter } from './CredibilityFilter'
import { RelevanceReranker } from './RelevanceReranker'
import { ContextPacker } from './ContextPacker'
import { CitationGraph } from './CitationGraph'

export class ContextBuilder {
  private deduplicator: Deduplicator
  private credibilityFilter: CredibilityFilter
  private reranker: RelevanceReranker
  private packer: ContextPacker
  private citationGraph: CitationGraph

  constructor() {
    this.deduplicator = new Deduplicator()
    this.credibilityFilter = new CredibilityFilter()
    this.reranker = new RelevanceReranker()
    this.packer = new ContextPacker()
    this.citationGraph = new CitationGraph()
  }

  /**
   * Build clean, trusted, citation-ready context from raw chunks
   */
  async build(
    chunks: ContextChunk[],
    query: NormalizedQuery,
    options: {
      projectId?: string
      workspaceContext?: string[]
      maxTokens?: number
    } = {}
  ): Promise<BuiltContext> {
    const originalCount = chunks.length

    // 1. Deduplication
    const dedupResult = await this.deduplicator.deduplicate(chunks)
    const afterDedup = dedupResult.chunks

    // 2. Credibility Filtering
    const credibilityResult = this.credibilityFilter.filter(afterDedup)
    const afterCredibility = credibilityResult.chunks

    // 3. Remove conflicts
    const afterConflicts = this.credibilityFilter.removeConflicts(afterCredibility)

    // 4. Relevance Reranking
    const reranked = this.reranker.rerank(afterConflicts, query, {
      projectId: options.projectId,
      workspaceContext: options.workspaceContext,
    })

    // 5. Context Packing
    const packingResult = await this.packer.pack(reranked, options.maxTokens)
    const packed = packingResult.chunks

    // 6. Build Citation Graph
    const { citations, mappings } = this.citationGraph.build(packed)

    // 7. Assemble final context text
    const contextText = this.assembleContextText(packed, citations)

    // 8. Calculate overall confidence
    const confidence = this.calculateConfidence(packed)

    // 9. Count sources
    const sources = this.countSources(packed)

    // 10. Build final context
    const builtContext: BuiltContext = {
      contextText,
      citations,
      citationMappings: mappings,
      confidence,
      sources,
      tokenCount: packingResult.tokenCount,
      metadata: {
        originalChunks: originalCount,
        afterDeduplication: afterDedup.length,
        afterCredibility: afterCredibility.length,
        afterPacking: packed.length,
      },
    }

    console.log(
      `[ContextBuilder] Built context: ${originalCount} → ${packed.length} chunks, ${packingResult.tokenCount} tokens, confidence ${confidence.toFixed(2)}`
    )

    return builtContext
  }

  /**
   * Assemble context text with inline citations
   */
  private assembleContextText(chunks: ContextChunk[], citations: Citation[]): string {
    const sections: string[] = []

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i]
      const citationId = citations[i]?.id || `cite_${i + 1}`

      // Format chunk with citation marker
      let section = chunk.content.trim()

      // Add source indicator
      const sourceInfo = this.formatSourceInfo(chunk, citationId)
      section = `${section}\n[${sourceInfo}]`

      sections.push(section)
    }

    return sections.join('\n\n')
  }

  /**
   * Format source information for citation
   */
  private formatSourceInfo(chunk: ContextChunk, citationId: string): string {
    if (chunk.url) {
      return `${citationId}: ${chunk.url}`
    }
    if (chunk.metadata.fileName) {
      let info = chunk.metadata.fileName
      if (chunk.page || chunk.metadata.pageNumber) {
        info += ` (Page ${chunk.page || chunk.metadata.pageNumber})`
      }
      return `${citationId}: ${info}`
    }
    if (chunk.metadata.filePath) {
      return `${citationId}: ${chunk.metadata.filePath}`
    }
    return citationId
  }

  /**
   * Calculate overall confidence with source quality weighting
   */
  private calculateConfidence(chunks: ContextChunk[]): number {
    if (chunks.length === 0) return 0

    // Weighted average (higher weight for top chunks) with source quality bonus
    let weightedSum = 0
    let weightSum = 0

    chunks.forEach((chunk, index) => {
      const baseWeight = 1 / (index + 1) // Higher weight for top results
      // Source quality bonus: web > kb > workspace
      const sourceBonus = 
        chunk.source === 'web' ? 0.1 : 
        chunk.source === 'kb' ? 0.05 : 
        0
      const weight = baseWeight + sourceBonus
      weightedSum += chunk.confidence * weight
      weightSum += weight
    })

    const calculated = weightSum > 0 ? weightedSum / weightSum : 0
    // Cap at 95% (never 100% to indicate some uncertainty)
    return Math.min(0.95, calculated)
  }

  /**
   * Count sources
   */
  private countSources(chunks: ContextChunk[]): {
    web: number
    kb: number
    workspace: number
    image: number
  } {
    const counts = { web: 0, kb: 0, workspace: 0, image: 0 }

    for (const chunk of chunks) {
      counts[chunk.source]++
    }

    return counts
  }
}
