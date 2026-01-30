/**
 * Arxiv API Integration
 */

export interface ArxivResult {
  id: string
  title: string
  authors: string[]
  summary: string
  published: Date
  pdfUrl: string
  url: string
}

export class ArxivSearch {
  private baseUrl = 'http://export.arxiv.org/api/query'

  /**
   * Check if Arxiv search is enabled
   */
  isAvailable(): boolean {
    return process.env.ARXIV_ENABLED !== 'false'
  }

  /**
   * Search Arxiv papers
   */
  async search(query: string, options: { maxResults?: number } = {}): Promise<ArxivResult[]> {
    if (!this.isAvailable()) {
      return []
    }

    const maxResults = options.maxResults || 10

    try {
      // Arxiv query format: search_query=all:keyword
      const searchQuery = `all:${query.split(' ').join('+AND+all:')}`
      const url = `${this.baseUrl}?search_query=${encodeURIComponent(searchQuery)}&start=0&max_results=${maxResults}&sortBy=relevance&sortOrder=descending`

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Accept': 'application/atom+xml',
        },
      })

      if (!response.ok) {
        throw new Error(`Arxiv API error: ${response.status}`)
      }

      const xmlText = await response.text()
      const results = this.parseArxivXML(xmlText)

      console.log(`[ArxivSearch] Found ${results.length} papers for query: "${query.substring(0, 50)}..."`)
      return results
    } catch (error: any) {
      console.error('[ArxivSearch] Search error:', error)
      return []
    }
  }

  /**
   * Parse Arxiv XML response
   */
  private parseArxivXML(xmlText: string): ArxivResult[] {
    const results: ArxivResult[] = []

    try {
      // Simple XML parsing (for production, consider using a proper XML parser)
      const entryRegex = /<entry>([\s\S]*?)<\/entry>/g
      let match

      while ((match = entryRegex.exec(xmlText)) !== null) {
        const entry = match[1]

        const idMatch = entry.match(/<id>(.*?)<\/id>/)
        const titleMatch = entry.match(/<title>(.*?)<\/title>/)
        const summaryMatch = entry.match(/<summary>(.*?)<\/summary>/)
        const publishedMatch = entry.match(/<published>(.*?)<\/published>/)

        // Extract authors
        const authorMatches = entry.matchAll(/<author><name>(.*?)<\/name><\/author>/g)
        const authors: string[] = []
        for (const authorMatch of authorMatches) {
          authors.push(authorMatch[1].trim())
        }

        if (idMatch && titleMatch && summaryMatch) {
          const arxivId = idMatch[1].replace('http://arxiv.org/abs/', '').replace('arXiv:', '')
          const pdfUrl = `https://arxiv.org/pdf/${arxivId}.pdf`
          const url = `https://arxiv.org/abs/${arxivId}`

          results.push({
            id: arxivId,
            title: titleMatch[1].replace(/\s+/g, ' ').trim(),
            authors,
            summary: summaryMatch[1].replace(/\s+/g, ' ').trim(),
            published: publishedMatch ? new Date(publishedMatch[1]) : new Date(),
            pdfUrl,
            url,
          })
        }
      }
    } catch (error: any) {
      console.error('[ArxivSearch] XML parsing error:', error)
    }

    return results
  }
}
