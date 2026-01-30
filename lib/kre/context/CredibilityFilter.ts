/**
 * Credibility Filter
 * Removes low-authority sources, outdated content, and conflicting information
 */

import { ContextChunk } from '../ContextChunk'
import { CredibilityResult } from './types'

export class CredibilityFilter {
  private minAuthorityScore: number = 0.3
  private maxAgeDays: number = 365 * 5 // 5 years

  /**
   * Filter chunks by credibility
   */
  filter(chunks: ContextChunk[]): CredibilityResult {
    const filtered: ContextChunk[] = []
    const reasons = new Map<string, string>()

    for (const chunk of chunks) {
      const reason = this.shouldRemove(chunk)
      if (reason) {
        reasons.set(this.getChunkId(chunk), reason)
      } else {
        filtered.push(chunk)
      }
    }

    const removed = chunks.length - filtered.length
    console.log(`[CredibilityFilter] Removed ${removed} low-credibility chunks (${chunks.length} → ${filtered.length})`)

    return {
      chunks: filtered,
      removed,
      reasons,
    }
  }

  /**
   * Check if chunk should be removed
   */
  private shouldRemove(chunk: ContextChunk): string | null {
    // Check authority score
    const authority = chunk.metadata.authorityScore || 0.5
    if (authority < this.minAuthorityScore) {
      return `Low authority score: ${authority.toFixed(2)}`
    }

    // Check if content is too old
    if (chunk.metadata.publishedAt) {
      const age = (Date.now() - new Date(chunk.metadata.publishedAt).getTime()) / (1000 * 60 * 60 * 24)
      if (age > this.maxAgeDays) {
        return `Content too old: ${Math.round(age)} days`
      }
    }

    // Check for opinion indicators (heuristic)
    const opinionKeywords = ['i think', 'i believe', 'in my opinion', 'i feel', 'personally']
    const contentLower = chunk.content.toLowerCase()
    if (opinionKeywords.some(keyword => contentLower.includes(keyword))) {
      // Only remove if authority is also low
      if (authority < 0.6) {
        return 'Opinion-based content with low authority'
      }
    }

    // Check for suspicious domains (spam, low-quality)
    if (chunk.source === 'web' && chunk.metadata.domain) {
      const suspiciousDomains = ['spam', 'clickbait', 'fake-news']
      const domainLower = chunk.metadata.domain.toLowerCase()
      if (suspiciousDomains.some(susp => domainLower.includes(susp))) {
        return `Suspicious domain: ${chunk.metadata.domain}`
      }
    }

    // Check content length (too short might be noise)
    if (chunk.content.trim().length < 20) {
      return 'Content too short (likely noise)'
    }

    return null // Keep this chunk
  }

  /**
   * Detect and remove conflicting information
   */
  removeConflicts(chunks: ContextChunk[]): ContextChunk[] {
    // Group chunks by topic (simple keyword-based grouping)
    const groups = this.groupByTopic(chunks)

    // For each group, keep only the highest authority chunk
    const resolved: ContextChunk[] = []

    for (const group of groups.values()) {
      if (group.length === 1) {
        resolved.push(group[0])
        continue
      }

      // Sort by authority and confidence
      group.sort((a, b) => {
        const authA = a.metadata.authorityScore || 0.5
        const authB = b.metadata.authorityScore || 0.5
        if (Math.abs(authA - authB) > 0.1) {
          return authB - authA
        }
        return b.confidence - a.confidence
      })

      // Keep top 1-2 (if they're from different sources)
      const sources = new Set<string>()
      for (const chunk of group) {
        const sourceKey = `${chunk.source}:${chunk.metadata.domain || 'unknown'}`
        if (sources.size < 2 && !sources.has(sourceKey)) {
          resolved.push(chunk)
          sources.add(sourceKey)
        }
      }
    }

    console.log(`[CredibilityFilter] Resolved conflicts: ${chunks.length} → ${resolved.length}`)
    return resolved
  }

  /**
   * Group chunks by topic (simple keyword-based)
   */
  private groupByTopic(chunks: ContextChunk[]): Map<string, ContextChunk[]> {
    const groups = new Map<string, ContextChunk[]>()
    const topicKeywords = new Map<string, string[]>() // chunkId -> keywords

    // Extract keywords from each chunk
    for (const chunk of chunks) {
      const keywords = this.extractKeywords(chunk.content)
      topicKeywords.set(this.getChunkId(chunk), keywords)
    }

    // Group chunks with similar keywords
    for (const chunk of chunks) {
      const keywords = topicKeywords.get(this.getChunkId(chunk)) || []
      let assigned = false

      for (const [topic, group] of groups.entries()) {
        const topicKeywords = topic.split(',').map(k => k.trim())
        const overlap = keywords.filter(k => topicKeywords.includes(k)).length

        if (overlap >= 2) {
          // Similar topic, add to group
          group.push(chunk)
          assigned = true
          break
        }
      }

      if (!assigned) {
        // New topic group
        const topicKey = keywords.slice(0, 3).join(',')
        groups.set(topicKey, [chunk])
      }
    }

    return groups
  }

  /**
   * Extract keywords from content
   */
  private extractKeywords(content: string): string[] {
    const stopWords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
      'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
      'this', 'that', 'these', 'those', 'what', 'which', 'who', 'where', 'when', 'why', 'how',
    ])

    return content
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(word => word.length > 3 && !stopWords.has(word))
      .slice(0, 10) // Top 10 keywords
  }

  /**
   * Get unique ID for chunk
   */
  private getChunkId(chunk: ContextChunk): string {
    return (
      chunk.url ||
      chunk.metadata.chunkId ||
      chunk.metadata.filePath ||
      chunk.content.substring(0, 50)
    )
  }
}
