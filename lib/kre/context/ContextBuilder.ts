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
    // Early return for empty chunks
    // PHASE 1 COMPATIBILITY: Empty context triggers LLM fallback in GroundedGenerator
    // This ensures users always get an answer, never "Not found" with 0% confidence
    if (chunks.length === 0) {
      console.warn('[ContextBuilder] No chunks provided, returning empty context (will trigger Phase 1 fallback)')
      return {
        contextText: '',
        citations: [],
        citationMappings: [],
        confidence: 0,
        qualityScore: 0, // Empty context has 0 quality
        sources: { web: 0, kb: 0, workspace: 0, image: 0 },
        tokenCount: 0,
        metadata: {
          originalChunks: 0,
          afterDeduplication: 0,
          afterCredibility: 0,
          afterPacking: 0,
        },
      }
    }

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
    const citationResult = this.citationGraph.build(packed)
    const { citations, mappings, coverage: citationCoverage, uncitedSentences } = citationResult

    // 7. Assemble final context text
    const contextText = this.assembleContextText(packed, citations)

    // 8. Calculate overall confidence
    const confidence = this.calculateConfidence(packed)

    // 9. Count sources
    const sources = this.countSources(packed)

    // 10. Calculate quality score
    const qualityScore = this.calculateQualityScore(
      packed,
      citationCoverage,
      afterDedup.length,
      originalCount
    )

    // 11. Build final context
    const builtContext: BuiltContext = {
      contextText,
      citations,
      citationMappings: mappings,
      confidence,
      qualityScore,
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
      `[ContextBuilder] Built context: ${originalCount} → ${packed.length} chunks, ${packingResult.tokenCount} tokens, confidence ${confidence.toFixed(2)}, quality ${qualityScore.toFixed(2)}`
    )

    // Log quality score breakdown
    console.log('[ContextBuilder]', JSON.stringify({
      stage: 'quality_scoring',
      qualityScore: qualityScore.toFixed(2),
      citationCoverage: citationCoverage.toFixed(2),
      chunkDiversity: this.calculateChunkDiversity(packed).toFixed(2),
      sourceAuthority: this.calculateSourceAuthority(packed).toFixed(2),
      repetitionRatio: this.calculateRepetitionRatio(originalCount, afterDedup.length).toFixed(2),
      timestamp: Date.now()
    }))

    if (qualityScore < 0.6) {
      console.warn(`[ContextBuilder] Low quality score: ${qualityScore.toFixed(2)} (target: 0.6)`)
    }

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

  /**
   * Calculate context quality score (0-1)
   * Formula:
   * qualityScore = 
   *   (citationCoverage * 0.4) +
   *   (chunkDiversity * 0.2) +
   *   (sourceAuthority * 0.2) +
   *   ((1 - repetitionRatio) * 0.2)
   */
  private calculateQualityScore(
    chunks: ContextChunk[],
    citationCoverage: number,
    afterDeduplication: number,
    originalCount: number
  ): number {
    // Citation Coverage (40% weight)
    const citationScore = citationCoverage

    // Chunk Diversity (20% weight): Number of unique sources / total chunks
    const chunkDiversity = this.calculateChunkDiversity(chunks)

    // Source Authority (20% weight): Average authority score of sources
    const sourceAuthority = this.calculateSourceAuthority(chunks)

    // Repetition Penalty (20% weight): Penalty for duplicate content
    const repetitionRatio = this.calculateRepetitionRatio(originalCount, afterDeduplication)
    const repetitionScore = 1 - repetitionRatio

    // Combine scores
    const qualityScore =
      citationScore * 0.4 +
      chunkDiversity * 0.2 +
      sourceAuthority * 0.2 +
      repetitionScore * 0.2

    // Cap at 1.0
    return Math.min(1.0, qualityScore)
  }

  /**
   * Calculate chunk diversity (unique sources / total chunks)
   */
  private calculateChunkDiversity(chunks: ContextChunk[]): number {
    if (chunks.length === 0) return 0

    // Count unique sources
    const uniqueSources = new Set<string>()
    for (const chunk of chunks) {
      const sourceKey = `${chunk.source}:${chunk.url || chunk.metadata.fileName || 'unknown'}`
      uniqueSources.add(sourceKey)
    }

    return uniqueSources.size / chunks.length
  }

  /**
   * Calculate average source authority score
   */
  private calculateSourceAuthority(chunks: ContextChunk[]): number {
    if (chunks.length === 0) return 0

    // Authority scoring: web > kb > workspace
    const authorityScores = chunks.map(chunk => {
      const baseAuthority =
        chunk.source === 'web' ? 0.9 :
        chunk.source === 'kb' ? 0.7 :
        chunk.source === 'workspace' ? 0.5 :
        0.3

      // Add metadata authority score if available
      const metadataAuthority = chunk.metadata.authorityScore || 0.5
      return (baseAuthority + metadataAuthority) / 2
    })

    const sum = authorityScores.reduce((a, b) => a + b, 0)
    return sum / authorityScores.length
  }

  /**
   * Calculate repetition ratio (duplicates / original)
   */
  private calculateRepetitionRatio(originalCount: number, afterDeduplication: number): number {
    if (originalCount === 0) return 0
    const duplicates = originalCount - afterDeduplication
    return duplicates / originalCount
  }
}
