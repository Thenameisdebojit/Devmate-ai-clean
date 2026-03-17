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
    console.log('[ContextBuilder] Building context from', originalCount, 'chunks')

    try {
      // 1. Deduplication (skip if only 1-2 chunks to preserve content)
      let afterDedup = chunks
      if (chunks.length > 2) {
        const dedupResult = await this.deduplicator.deduplicate(chunks)
        afterDedup = dedupResult.chunks
        console.log('[ContextBuilder] After deduplication:', afterDedup.length, 'chunks')
      } else {
        console.log('[ContextBuilder] Skipping deduplication for minimal chunks')
      }

      // 2. Credibility Filtering (be lenient with minimal chunks)
      let afterCredibility = afterDedup
      if (afterDedup.length > 1) {
        const credibilityResult = this.credibilityFilter.filter(afterDedup)
        afterCredibility = credibilityResult.chunks
        // If filtering removed everything, keep original
        if (afterCredibility.length === 0 && afterDedup.length > 0) {
          console.warn('[ContextBuilder] Credibility filter removed all chunks, keeping original')
          afterCredibility = afterDedup
        }
        console.log('[ContextBuilder] After credibility filtering:', afterCredibility.length, 'chunks')
      } else {
        console.log('[ContextBuilder] Skipping credibility filtering for minimal chunks')
      }

      // 3. Remove conflicts (skip for minimal chunks)
      let afterConflicts = afterCredibility
      if (afterCredibility.length > 2) {
        afterConflicts = this.credibilityFilter.removeConflicts(afterCredibility)
        console.log('[ContextBuilder] After conflict removal:', afterConflicts.length, 'chunks')
      } else {
        console.log('[ContextBuilder] Skipping conflict removal for minimal chunks')
      }

      // 4. Relevance Reranking (always do this, even for minimal chunks)
      const reranked = this.reranker.rerank(afterConflicts, query, {
        projectId: options.projectId,
        workspaceContext: options.workspaceContext,
      })
      console.log('[ContextBuilder] After reranking:', reranked.length, 'chunks')

      // 5. Context Packing (ensure we keep at least top chunks)
      const packingResult = await this.packer.pack(reranked, options.maxTokens)
      let packed = packingResult.chunks
      
      // CRITICAL FIX: Ensure packed chunks have non-empty content
      packed = packed.filter(chunk => chunk.content && chunk.content.trim().length > 0)
      
      // If all chunks were filtered out, use reranked chunks with content
      if (packed.length === 0 && reranked.length > 0) {
        console.warn('[ContextBuilder] Packed chunks have no content, using top reranked chunks')
        packed = reranked.slice(0, Math.min(5, reranked.length)).filter(
          chunk => chunk.content && chunk.content.trim().length > 0
        )
      }
      
      // If still empty, use original chunks with content
      if (packed.length === 0 && chunks.length > 0) {
        console.warn('[ContextBuilder] All chunks filtered, using original chunks with content')
        packed = chunks.slice(0, Math.min(3, chunks.length)).filter(
          chunk => chunk.content && chunk.content.trim().length > 0
        )
      }
      
      console.log('[ContextBuilder] After packing:', packed.length, 'chunks with content')

      // 6. Build Citation Graph
      const citationResult = this.citationGraph.build(packed)
      const { citations, mappings, coverage: citationCoverage, uncitedSentences } = citationResult
      console.log('[ContextBuilder] Built', citations.length, 'citations with', (citationCoverage * 100).toFixed(1) + '% coverage')

      // 7. Assemble final context text
      const contextText = this.assembleContextText(packed, citations)
      console.log('[ContextBuilder] Context text length:', contextText.length)

      // 8. Calculate overall confidence
      const confidence = this.calculateConfidence(packed)
      console.log('[ContextBuilder] Context confidence:', confidence.toFixed(2))

      // 9. Count sources
      const sources = this.countSources(packed)
      console.log('[ContextBuilder] Sources:', sources)

      // 10. Calculate quality score
      const qualityScore = this.calculateQualityScore(
        packed,
        citationCoverage,
        afterDedup.length,
        originalCount
      )
      console.log('[ContextBuilder] Quality score:', qualityScore.toFixed(2))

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
    } catch (error: any) {
      // Never fail silently - build minimal context from top chunks
      console.error('[ContextBuilder] Error building context, creating minimal context:', error.message)
      
      // Create minimal context from top chunks (filter to ensure they have content)
      const topChunks = chunks
        .slice(0, Math.min(3, chunks.length))
        .filter(chunk => chunk.content && chunk.content.trim().length > 0)
      
      // If no chunks with content, use any chunks with metadata
      const usableChunks = topChunks.length > 0 ? topChunks : chunks.slice(0, Math.min(3, chunks.length))
      
      const minimalCitations = usableChunks.map((chunk, idx) => {
        const snippet = chunk.content?.substring(0, 200) || chunk.url || chunk.metadata?.fileName || 'Source'
        return {
          id: `min-${idx}`,
          source: chunk.source,
          url: chunk.url,
          fileName: chunk.metadata?.fileName,
          snippet,
          confidence: chunk.confidence,
        }
      })
      
      // Build minimal contextText using assembleContextText to ensure consistency
      let minimalContextText = ''
      if (usableChunks.length > 0) {
        minimalContextText = this.assembleContextText(usableChunks, minimalCitations)
      }
      
      // If still empty, build from citations
      if (minimalContextText.length === 0 && minimalCitations.length > 0) {
        minimalContextText = minimalCitations.map((citation, idx) => {
          const snippet = citation.snippet || citation.url || citation.fileName || 'Source'
          return `${snippet}\n[cite_${idx + 1}: ${citation.url || citation.fileName || 'source'}]`
        }).join('\n\n')
      }
      
      const minimalSources = this.countSources(usableChunks)
      
      return {
        contextText: minimalContextText,
        citations: minimalCitations,
        citationMappings: [],
        confidence: Math.max(0.4, this.calculateConfidence(usableChunks)),
        qualityScore: 0.5, // Medium quality for fallback
        sources: minimalSources,
        tokenCount: minimalContextText.length / 4, // Rough estimate
        metadata: {
          originalChunks: originalCount,
          afterDeduplication: usableChunks.length,
          afterCredibility: usableChunks.length,
          afterPacking: usableChunks.length,
        },
      }
    }
  }

  /**
   * Assemble context text with inline citations
   */
  private assembleContextText(chunks: ContextChunk[], citations: Citation[]): string {
    // CRITICAL FIX: If chunks are empty but citations exist, build from citations
    if (chunks.length === 0 && citations.length > 0) {
      console.log('[ContextBuilder] Chunks empty but citations exist, building contextText from citations')
      return citations.map((citation, idx) => {
        const snippet = citation.snippet || citation.url || citation.fileName || 'Source'
        const source = citation.url || citation.fileName || `cite_${idx + 1}`
        return `${snippet}\n[cite_${idx + 1}: ${source}]`
      }).join('\n\n')
    }
    
    const sections: string[] = []

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i]
      const citationId = citations[i]?.id || `cite_${i + 1}`

      // CRITICAL FIX: Ensure chunk has content (fallback to metadata or citation)
      let section = chunk.content?.trim()
      
      // If chunk content is empty, try fallbacks
      if (!section || section.length === 0) {
        // Try citation snippet
        const citation = citations[i]
        section = citation?.snippet || citation?.url || citation?.fileName
        
        // Try chunk metadata
        if (!section) {
          section = chunk.metadata?.fileName || chunk.url || chunk.metadata?.filePath
        }
        
        // Last resort
        if (!section) {
          section = `Content from ${chunk.source} source`
        }
      }

      // Add source indicator
      const sourceInfo = this.formatSourceInfo(chunk, citationId)
      section = `${section}\n[${sourceInfo}]`

      sections.push(section)
    }

    const result = sections.length > 0 ? sections.join('\n\n') : ''
    
    // CRITICAL FIX: If still empty but citations exist, build from citations
    if (result.length === 0 && citations.length > 0) {
      console.warn('[ContextBuilder] Assembled contextText is empty, building from citations')
      return citations.map((citation, idx) => {
        const snippet = citation.snippet || citation.url || citation.fileName || 'Source'
        const source = citation.url || citation.fileName || `cite_${idx + 1}`
        return `${snippet}\n[cite_${idx + 1}: ${source}]`
      }).join('\n\n')
    }
    
    return result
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
