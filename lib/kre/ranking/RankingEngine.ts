/**
 * Ranking Engine
 * Multi-signal ranking: relevance, freshness, authority, context match
 */

import { ContextChunk } from '../ContextChunk'
import { NormalizedQuery } from '../types'

export interface RankingWeights {
  relevance: number
  freshness: number
  authority: number
  contextMatch: number
}

export class RankingEngine {
  private defaultWeights: RankingWeights = {
    relevance: 0.4,
    freshness: 0.2,
    authority: 0.2,
    contextMatch: 0.2,
  }

  /**
   * Rank chunks using multi-signal scoring
   */
  rank(
    chunks: ContextChunk[],
    query: NormalizedQuery,
    options: {
      projectId?: string
      weights?: Partial<RankingWeights>
    } = {}
  ): ContextChunk[] {
    if (chunks.length === 0) return []

    const weights = { ...this.defaultWeights, ...options.weights }

    // Calculate scores for each chunk
    const scored = chunks.map(chunk => {
      const relevanceScore = this.calculateRelevance(chunk, query)
      const freshnessScore = this.calculateFreshness(chunk, query)
      const authorityScore = this.calculateAuthority(chunk)
      const contextScore = this.calculateContextMatch(chunk, query, options.projectId)

      // Weighted combination
      const finalScore =
        relevanceScore * weights.relevance +
        freshnessScore * weights.freshness +
        authorityScore * weights.authority +
        contextScore * weights.contextMatch

      return {
        ...chunk,
        confidence: finalScore, // Update confidence with final score
      }
    })

    // Sort by final score (descending)
    scored.sort((a, b) => b.confidence - a.confidence)

    // Apply repetition penalty
    const deduplicated = this.applyRepetitionPenalty(scored)

    return deduplicated
  }

  /**
   * Calculate relevance score (based on existing confidence and query match)
   */
  private calculateRelevance(chunk: ContextChunk, query: NormalizedQuery): number {
    // Start with existing confidence (from vector similarity, etc.)
    let score = chunk.confidence

    // Boost if keywords match in content
    const contentLower = chunk.content.toLowerCase()
    const keywordMatches = query.keywords.filter(keyword =>
      contentLower.includes(keyword.toLowerCase())
    ).length

    if (keywordMatches > 0) {
      score += (keywordMatches / query.keywords.length) * 0.1 // Up to 10% boost
    }

    // Boost if synonyms match
    const synonymMatches = query.synonyms.filter(synonym =>
      contentLower.includes(synonym.toLowerCase())
    ).length

    if (synonymMatches > 0) {
      score += (synonymMatches / Math.max(query.synonyms.length, 1)) * 0.05 // Up to 5% boost
    }

    // Boost if filename matches query
    if (chunk.metadata.fileName) {
      const fileNameLower = chunk.metadata.fileName.toLowerCase()
      if (query.keywords.some(k => fileNameLower.includes(k.toLowerCase()))) {
        score += 0.1 // 10% boost for filename match
      }
    }

    return Math.min(1, score) // Cap at 1.0
  }

  /**
   * Calculate freshness score with query-type dependent decay
   */
  private calculateFreshness(chunk: ContextChunk, query?: NormalizedQuery): number {
    if (!chunk.metadata.publishedAt) {
      // No date info, default to medium freshness
      return 0.5
    }

    const publishedDate = new Date(chunk.metadata.publishedAt)
    const now = new Date()
    const daysSince = (now.getTime() - publishedDate.getTime()) / (1000 * 60 * 60 * 24)

    // Determine query type from query intent or keywords
    const queryType = this.detectQueryType(query)

    // Query-type specific freshness decay
    let halfLife: number
    switch (queryType) {
      case 'news':
        halfLife = 7 // News queries: 7 days half-life
        break
      case 'technical':
        halfLife = 180 // Technical queries: 180 days half-life
        break
      case 'academic':
        halfLife = 365 // Academic queries: 365 days half-life
        break
      default:
        halfLife = 90 // General queries: 90 days half-life
    }

    // Exponential decay: score = 0.5^(daysSince / halfLife)
    const freshnessScore = Math.pow(0.5, daysSince / halfLife)
    
    // Cap at 1.0 and ensure minimum of 0.1
    return Math.max(0.1, Math.min(1.0, freshnessScore))
  }

  /**
   * Detect query type from query intent or keywords
   */
  private detectQueryType(query?: NormalizedQuery): 'news' | 'technical' | 'academic' | 'general' {
    if (!query) return 'general'

    const queryText = (query.originalQuery || '').toLowerCase()
    const keywords = query.keywords.map(k => k.toLowerCase())

    // News indicators
    const newsKeywords = ['news', 'latest', 'recent', 'today', 'breaking', 'update', 'announcement']
    if (newsKeywords.some(k => queryText.includes(k) || keywords.includes(k))) {
      return 'news'
    }

    // Technical indicators
    const technicalKeywords = ['how to', 'tutorial', 'guide', 'implementation', 'code', 'api', 'sdk', 'framework']
    if (technicalKeywords.some(k => queryText.includes(k) || keywords.some(kw => kw.includes(k)))) {
      return 'technical'
    }

    // Academic indicators
    const academicKeywords = ['research', 'study', 'paper', 'thesis', 'academic', 'scholarly', 'journal']
    if (academicKeywords.some(k => queryText.includes(k) || keywords.includes(k))) {
      return 'academic'
    }

    return 'general'
  }

  /**
   * Calculate authority score
   */
  private calculateAuthority(chunk: ContextChunk): number {
    // Use metadata authority score if available
    if (chunk.metadata.authorityScore !== undefined) {
      return chunk.metadata.authorityScore
    }

    // Default authority by source
    switch (chunk.source) {
      case 'web':
        // Web sources: check domain
        if (chunk.metadata.domain) {
          const domain = chunk.metadata.domain.toLowerCase()
          if (domain.includes('arxiv.org') || domain.includes('github.com') || domain.includes('stackoverflow.com')) {
            return 0.9
          }
          if (domain.includes('wikipedia.org') || domain.includes('ieee.org')) {
            return 0.95
          }
        }
        return 0.6 // Default web authority

      case 'kb':
        // Knowledge base: user-uploaded, trusted
        return 0.8

      case 'workspace':
        // Workspace: user's own code, high trust
        return 0.85

      case 'image':
        // Images: medium authority
        return 0.7

      default:
        return 0.5
    }
  }

  /**
   * Calculate context match score
   */
  private calculateContextMatch(
    chunk: ContextChunk,
    query: NormalizedQuery,
    projectId?: string
  ): number {
    let score = 0.5 // Base score

    // Boost if matches query intent
    if (query.intent === 'code' && chunk.source === 'workspace') {
      score += 0.2 // Workspace is great for code queries
    }

    if (query.intent === 'explanation' && chunk.source === 'web') {
      score += 0.15 // Web is good for explanations
    }

    if (query.intent === 'factual' && chunk.source === 'kb') {
      score += 0.15 // KB is good for factual queries
    }

    // Boost if matches project context
    if (projectId && chunk.metadata.projectId === projectId) {
      score += 0.1 // Same project boost
    }

    // Boost if matches domain
    if (query.domains.length > 0 && chunk.metadata.domain) {
      const chunkDomain = chunk.metadata.domain.toLowerCase()
      if (query.domains.some(d => chunkDomain.includes(d.toLowerCase()))) {
        score += 0.1 // Domain match boost
      }
    }

    return Math.min(1, score)
  }

  /**
   * Apply repetition penalty (reduce score for similar chunks)
   */
  private applyRepetitionPenalty(chunks: ContextChunk[]): ContextChunk[] {
    const penalized: ContextChunk[] = []
    const seenContent: Set<string> = new Set()

    for (const chunk of chunks) {
      // Create content signature (first 100 chars)
      const signature = chunk.content.substring(0, 100).toLowerCase()

      // Check if similar content already seen
      let isRepetitive = false
      for (const seen of seenContent) {
        if (this.contentSimilarity(signature, seen) > 0.8) {
          isRepetitive = true
          break
        }
      }

      if (isRepetitive) {
        // Apply penalty: reduce confidence by 20%
        penalized.push({
          ...chunk,
          confidence: chunk.confidence * 0.8,
        })
      } else {
        penalized.push(chunk)
        seenContent.add(signature)
      }
    }

    // Re-sort after penalty
    return penalized.sort((a, b) => b.confidence - a.confidence)
  }

  /**
   * Calculate content similarity (simple)
   */
  private contentSimilarity(str1: string, str2: string): number {
    const words1 = new Set(str1.toLowerCase().split(/\s+/))
    const words2 = new Set(str2.toLowerCase().split(/\s+/))

    const intersection = new Set([...words1].filter(x => words2.has(x)))
    const union = new Set([...words1, ...words2])

    return union.size > 0 ? intersection.size / union.size : 0
  }
}
