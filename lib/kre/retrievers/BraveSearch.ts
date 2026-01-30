/**
 * Brave Search API Integration
 */

export interface BraveSearchResult {
  title: string
  url: string
  description: string
  age?: string
}

export interface BraveSearchResponse {
  web?: {
    results?: BraveSearchResult[]
  }
}

export class BraveSearch {
  private apiKey: string | null = null
  private baseUrl = 'https://api.search.brave.com/res/v1/web/search'

  constructor() {
    this.apiKey = process.env.BRAVE_API_KEY || null
  }

  /**
   * Check if Brave Search is available
   */
  isAvailable(): boolean {
    return !!this.apiKey
  }

  /**
   * Search the web using Brave API
   */
  async search(query: string, options: { maxResults?: number } = {}): Promise<BraveSearchResult[]> {
    if (!this.apiKey) {
      console.warn('[BraveSearch] BRAVE_API_KEY not configured')
      return []
    }

    const maxResults = options.maxResults || 10

    try {
      const url = new URL(this.baseUrl)
      url.searchParams.set('q', query)
      url.searchParams.set('count', String(maxResults))
      url.searchParams.set('safesearch', 'moderate')

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'Accept-Encoding': 'gzip',
          'X-Subscription-Token': this.apiKey,
        },
      })

      if (!response.ok) {
        throw new Error(`Brave API error: ${response.status} ${response.statusText}`)
      }

      const data: BraveSearchResponse = await response.json()

      const results: BraveSearchResult[] = (data.web?.results || []).map(result => ({
        title: result.title || 'Untitled',
        url: result.url || '',
        description: result.description || '',
        age: result.age,
      }))

      console.log(`[BraveSearch] Found ${results.length} results for query: "${query.substring(0, 50)}..."`)
      return results
    } catch (error: any) {
      console.error('[BraveSearch] Search error:', error)
      return []
    }
  }
}
