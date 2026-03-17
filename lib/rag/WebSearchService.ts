/**
 * Web Search Service for RAG
 * Integrates web search results with local RAG
 */

export interface WebSearchResult {
  title: string
  url: string
  content: string
  score: number
  publishedDate?: string
}

export interface WebSearchOptions {
  maxResults?: number
  searchDepth?: 'basic' | 'advanced'
  includeAnswer?: boolean
}

export class WebSearchService {
  private tavilyApiKey: string | null = null

  constructor() {
    this.tavilyApiKey = process.env.TAVILY_API_KEY || null
    if (this.tavilyApiKey) {
      console.log('[WebSearchService] TAVILY_API_KEY initialized')
    } else {
      console.warn('[WebSearchService] TAVILY_API_KEY not found in environment')
    }
  }

  /**
   * Refresh API key from environment (useful for runtime checks)
   */
  refreshApiKey(): void {
    const newKey = process.env.TAVILY_API_KEY || null
    const wasAvailable = !!this.tavilyApiKey
    const isAvailable = !!newKey
    
    this.tavilyApiKey = newKey
    
    if (wasAvailable !== isAvailable) {
      console.log(`[WebSearchService] API key status changed: ${wasAvailable ? 'available' : 'unavailable'} -> ${isAvailable ? 'available' : 'unavailable'}`)
    }
  }

  /**
   * Search the web using Tavily API
   */
  async search(
    query: string,
    options: WebSearchOptions = {}
  ): Promise<WebSearchResult[]> {
    if (!this.tavilyApiKey) {
      console.warn('[WebSearchService] TAVILY_API_KEY not configured, skipping web search')
      return []
    }

    const maxResults = options.maxResults || 5
    const searchDepth = options.searchDepth || 'basic'

    try {
      const response = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          api_key: this.tavilyApiKey,
          query,
          search_depth: searchDepth,
          max_results: maxResults,
          include_answer: options.includeAnswer || false,
          include_images: false,
        }),
      })

      if (!response.ok) {
        throw new Error(`Tavily API error: ${response.status}`)
      }

      const data = await response.json()

      const results: WebSearchResult[] = (data.results || []).map((result: any, index: number) => ({
        title: result.title || 'Untitled',
        url: result.url || '',
        content: result.content || '',
        score: 1 - index * 0.1, // Decreasing score based on rank
        publishedDate: result.published_date,
      }))

      console.log(`[WebSearchService] Found ${results.length} web results for query: "${query.substring(0, 50)}..."`)
      return results
    } catch (error: any) {
      console.error('[WebSearchService] Web search error:', error)
      return []
    }
  }

  /**
   * Check if web search is available
   * Optionally refresh API key before checking
   */
  isAvailable(refresh: boolean = false): boolean {
    if (refresh) {
      this.refreshApiKey()
    }
    const available = !!this.tavilyApiKey
    console.log(`[WebSearchService] isAvailable(${refresh ? 'refreshed' : 'cached'}): ${available}`)
    return available
  }

  /**
   * Format web search results for embedding
   */
  formatForEmbedding(results: WebSearchResult[]): string {
    return results
      .map(
        (result, idx) =>
          `[Web Source ${idx + 1}] ${result.title}\nURL: ${result.url}\nContent: ${result.content.substring(0, 500)}${result.content.length > 500 ? '...' : ''}`
      )
      .join('\n\n')
  }

  /**
   * Format web search results for citation
   */
  formatForCitation(results: WebSearchResult[]): string {
    return results
      .map((result, idx) => `[Web ${idx + 1}] ${result.title} - ${result.url}`)
      .join('\n')
  }
}
