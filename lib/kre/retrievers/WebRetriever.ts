/**
 * Multi-Provider Web Retriever
 * Integrates Tavily, Brave, and Arxiv
 */

import { ContextChunk } from '../ContextChunk'
import { getKREConfig } from '../config'
import { WebSearchService } from '../../rag/WebSearchService'
import { BraveSearch } from './BraveSearch'
import { ArxivSearch } from './ArxivSearch'

export class WebRetriever {
  private webSearchService: WebSearchService
  private braveSearch: BraveSearch
  private arxivSearch: ArxivSearch
  private config = getKREConfig()

  constructor() {
    this.webSearchService = new WebSearchService()
    this.braveSearch = new BraveSearch()
    this.arxivSearch = new ArxivSearch()
  }

  /**
   * Retrieve web results from all enabled providers
   */
  async retrieve(query: string, subQueries: string[] = []): Promise<ContextChunk[]> {
    if (!this.config.webSearchEnabled) {
      return []
    }

    const allChunks: ContextChunk[] = []

    // Execute all providers in parallel
    const promises: Promise<ContextChunk[]>[] = []

    // Tavily
    if (this.config.tavilyEnabled && this.webSearchService.isAvailable()) {
      promises.push(this.retrieveFromTavily(query, subQueries))
    }

    // Brave
    if (this.config.braveEnabled && this.braveSearch.isAvailable()) {
      promises.push(this.retrieveFromBrave(query, subQueries))
    }

    // Arxiv (only for academic queries)
    if (this.config.arxivEnabled && this.arxivSearch.isAvailable() && this.isAcademicQuery(query)) {
      promises.push(this.retrieveFromArxiv(query))
    }

    // Wait for all providers (with timeout handled by orchestrator)
    const results = await Promise.allSettled(promises)

    // Collect successful results
    for (const result of results) {
      if (result.status === 'fulfilled') {
        allChunks.push(...result.value)
      } else {
        console.warn('[WebRetriever] Provider failed:', result.reason)
      }
    }

    // Deduplicate by URL
    const seenUrls = new Set<string>()
    const uniqueChunks = allChunks.filter(chunk => {
      if (!chunk.url) return true
      if (seenUrls.has(chunk.url)) return false
      seenUrls.add(chunk.url)
      return true
    })

    console.log(`[WebRetriever] Retrieved ${uniqueChunks.length} unique web chunks from ${promises.length} providers`)
    return uniqueChunks
  }

  /**
   * Retrieve from Tavily
   */
  private async retrieveFromTavily(query: string, subQueries: string[]): Promise<ContextChunk[]> {
    const chunks: ContextChunk[] = []
    const queries = [query, ...subQueries].slice(0, 3) // Limit to 3 queries

    for (const q of queries) {
      try {
        const results = await this.webSearchService.search(q, {
          maxResults: 5,
          searchDepth: 'basic',
        })

        for (const result of results) {
          chunks.push(
            ContextChunk.create({
              content: result.content,
              source: 'web',
              url: result.url,
              confidence: result.score,
              modality: 'text',
              metadata: {
                fileName: result.title,
                publishedAt: result.publishedDate ? new Date(result.publishedDate) : undefined,
                authorityScore: this.calculateAuthorityScore(result.url),
                domain: this.extractDomain(result.url),
              },
            })
          )
        }

        // Also extract images from Tavily response if available
        // Note: WebSearchService doesn't return images, but we can check the raw response
        // For now, images are handled by ImageRetriever separately
      } catch (error: any) {
        console.warn('[WebRetriever] Tavily search failed:', error.message)
      }
    }

    return chunks
  }

  /**
   * Retrieve from Brave
   */
  private async retrieveFromBrave(query: string, subQueries: string[]): Promise<ContextChunk[]> {
    const chunks: ContextChunk[] = []
    const queries = [query, ...subQueries].slice(0, 2) // Limit to 2 queries

    for (const q of queries) {
      try {
        const results = await this.braveSearch.search(q, { maxResults: 5 })

        for (const result of results) {
          chunks.push(
            ContextChunk.create({
              content: result.description || result.title,
              source: 'web',
              url: result.url,
              confidence: 0.7, // Default confidence for Brave results
              modality: 'text',
              metadata: {
                fileName: result.title,
                authorityScore: this.calculateAuthorityScore(result.url),
                domain: this.extractDomain(result.url),
              },
            })
          )
        }
      } catch (error: any) {
        console.warn('[WebRetriever] Brave search failed:', error.message)
      }
    }

    return chunks
  }

  /**
   * Retrieve from Arxiv
   */
  private async retrieveFromArxiv(query: string): Promise<ContextChunk[]> {
    const chunks: ContextChunk[] = []

    try {
      const results = await this.arxivSearch.search(query, { maxResults: 5 })

      for (const result of results) {
        chunks.push(
          ContextChunk.create({
            content: `${result.title}\n\n${result.summary}`,
            source: 'web',
            url: result.url,
            confidence: 0.85, // High confidence for academic papers
            modality: 'pdf',
            metadata: {
              fileName: result.title,
              publishedAt: result.published,
              authorityScore: 0.9, // Academic papers have high authority
              domain: 'arxiv.org',
            },
          })
        )
      }
    } catch (error: any) {
      console.warn('[WebRetriever] Arxiv search failed:', error.message)
    }

    return chunks
  }

  /**
   * Check if query is academic/research-oriented
   */
  private isAcademicQuery(query: string): boolean {
    const academicKeywords = [
      'paper', 'research', 'study', 'arxiv', 'academic', 'scientific', 'publication',
      'journal', 'conference', 'thesis', 'dissertation', 'algorithm', 'methodology',
    ]
    const lower = query.toLowerCase()
    return academicKeywords.some(keyword => lower.includes(keyword))
  }

  /**
   * Calculate authority score based on domain
   */
  private calculateAuthorityScore(url: string): number {
    const domain = this.extractDomain(url)
    if (!domain) return 0.5

    // High authority domains
    const highAuthority = [
      'arxiv.org', 'github.com', 'stackoverflow.com', 'wikipedia.org',
      'ieee.org', 'acm.org', 'nature.com', 'science.org',
    ]

    // Medium authority domains
    const mediumAuthority = [
      'medium.com', 'dev.to', 'towardsdatascience.com', 'freecodecamp.org',
    ]

    if (highAuthority.some(d => domain.includes(d))) return 0.9
    if (mediumAuthority.some(d => domain.includes(d))) return 0.7
    return 0.5
  }

  /**
   * Extract domain from URL
   */
  private extractDomain(url: string): string | undefined {
    try {
      const urlObj = new URL(url)
      return urlObj.hostname.replace('www.', '')
    } catch {
      return undefined
    }
  }
}
