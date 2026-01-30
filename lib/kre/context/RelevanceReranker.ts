/**
 * Relevance Reranker
 * Re-ranks chunks based on user intent, domain, workspace context, and project relevance
 */

import { ContextChunk } from '../ContextChunk'
import { NormalizedQuery } from '../types'

export class RelevanceReranker {
  /**
   * Re-rank chunks based on context-aware relevance
   */
  rerank(
    chunks: ContextChunk[],
    query: NormalizedQuery,
    options: {
      projectId?: string
      workspaceContext?: string[]
    } = {}
  ): ContextChunk[] {
    if (chunks.length === 0) return []

    const scored = chunks.map(chunk => {
      let relevanceScore = chunk.confidence // Start with existing confidence

      // Intent-based boost
      relevanceScore += this.calculateIntentMatch(chunk, query)

      // Domain match boost
      relevanceScore += this.calculateDomainMatch(chunk, query)

      // Workspace context boost
      if (options.workspaceContext) {
        relevanceScore += this.calculateWorkspaceMatch(chunk, options.workspaceContext)
      }

      // Project relevance boost
      if (options.projectId && chunk.metadata.projectId === options.projectId) {
        relevanceScore += 0.15 // Strong boost for same project
      }

      // Query overlap boost
      relevanceScore += this.calculateQueryOverlap(chunk, query)

      return {
        ...chunk,
        confidence: Math.min(1, relevanceScore), // Cap at 1.0
      }
    })

    // Sort by final relevance score
    scored.sort((a, b) => b.confidence - a.confidence)

    return scored
  }

  /**
   * Calculate intent match score
   */
  private calculateIntentMatch(chunk: ContextChunk, query: NormalizedQuery): number {
    let score = 0

    switch (query.intent) {
      case 'code':
        // Code queries prefer workspace and KB
        if (chunk.source === 'workspace') score += 0.2
        if (chunk.source === 'kb' && chunk.modality === 'text') score += 0.15
        // Check if content looks like code
        if (this.looksLikeCode(chunk.content)) score += 0.1
        break

      case 'explanation':
        // Explanations prefer web and KB
        if (chunk.source === 'web') score += 0.15
        if (chunk.source === 'kb' && chunk.modality === 'pdf') score += 0.1
        break

      case 'factual':
        // Factual queries prefer authoritative sources
        const authority = chunk.metadata.authorityScore || 0.5
        if (authority > 0.8) score += 0.15
        if (chunk.source === 'kb') score += 0.1
        break

      case 'search':
        // Search queries prefer diverse sources
        score += 0.05 // Small boost for all
        break

      case 'mixed':
        // Mixed queries prefer multimodal
        if (chunk.modality === 'image') score += 0.1
        if (chunk.source === 'workspace') score += 0.1
        break
    }

    return score
  }

  /**
   * Calculate domain match score
   */
  private calculateDomainMatch(chunk: ContextChunk, query: NormalizedQuery): number {
    if (query.domains.length === 0) return 0

    let score = 0

    // Check if chunk domain matches query domains
    if (chunk.metadata.domain) {
      const chunkDomain = chunk.metadata.domain.toLowerCase()
      const matches = query.domains.some(d => chunkDomain.includes(d.toLowerCase()))
      if (matches) score += 0.1
    }

    // Check if filename suggests domain match
    if (chunk.metadata.fileName) {
      const fileName = chunk.metadata.fileName.toLowerCase()
      const matches = query.domains.some(d => fileName.includes(d.toLowerCase()))
      if (matches) score += 0.05
    }

    return score
  }

  /**
   * Calculate workspace context match
   */
  private calculateWorkspaceMatch(chunk: ContextChunk, workspaceContext: string[]): number {
    if (chunk.source !== 'workspace') return 0

    let score = 0
    const contentLower = chunk.content.toLowerCase()

    // Check if chunk mentions workspace context
    for (const context of workspaceContext) {
      if (contentLower.includes(context.toLowerCase())) {
        score += 0.1
      }
    }

    return Math.min(0.2, score) // Cap at 0.2
  }

  /**
   * Calculate query overlap score
   */
  private calculateQueryOverlap(chunk: ContextChunk, query: NormalizedQuery): number {
    const contentLower = chunk.content.toLowerCase()
    const queryLower = query.originalQuery.toLowerCase()

    let score = 0

    // Exact phrase match
    if (contentLower.includes(queryLower)) {
      score += 0.15
    }

    // Keyword matches
    const keywordMatches = query.keywords.filter(k => contentLower.includes(k.toLowerCase())).length
    if (keywordMatches > 0) {
      score += (keywordMatches / query.keywords.length) * 0.1
    }

    // Synonym matches
    const synonymMatches = query.synonyms.filter(s => contentLower.includes(s.toLowerCase())).length
    if (synonymMatches > 0) {
      score += (synonymMatches / Math.max(query.synonyms.length, 1)) * 0.05
    }

    return score
  }

  /**
   * Check if content looks like code
   */
  private looksLikeCode(content: string): boolean {
    const codeIndicators = [
      'function', 'class', 'const', 'let', 'var', 'import', 'export',
      'def ', 'return', 'if (', 'for (', 'while (', '=>', '()',
      '{', '}', ';', '//', '/*', '#include',
    ]

    const contentLower = content.toLowerCase()
    const matches = codeIndicators.filter(indicator => contentLower.includes(indicator)).length

    return matches >= 3 // At least 3 code indicators
  }
}
