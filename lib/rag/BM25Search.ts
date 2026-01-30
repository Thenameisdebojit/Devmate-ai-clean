/**
 * BM25 Keyword Search Implementation
 * Lightweight BM25 algorithm for keyword-based retrieval
 */

export interface BM25Document {
  id: string
  text: string
  metadata?: any
}

export interface BM25Result {
  id: string
  score: number
  text: string
  metadata?: any
}

export class BM25Search {
  private documents: BM25Document[] = []
  private documentFrequencies: Map<string, number> = new Map()
  private documentLengths: number[] = []
  private averageDocLength: number = 0
  private k1: number = 1.5 // BM25 parameter
  private b: number = 0.75 // BM25 parameter

  /**
   * Index documents for BM25 search
   */
  indexDocuments(documents: BM25Document[]): void {
    this.documents = documents
    this.documentLengths = documents.map(doc => this.tokenize(doc.text).length)
    this.averageDocLength =
      this.documentLengths.reduce((a, b) => a + b, 0) / documents.length || 1

    // Calculate document frequencies (how many documents contain each term)
    this.documentFrequencies.clear()
    for (const doc of documents) {
      const terms = new Set(this.tokenize(doc.text))
      for (const term of terms) {
        this.documentFrequencies.set(
          term,
          (this.documentFrequencies.get(term) || 0) + 1
        )
      }
    }
  }

  /**
   * Search documents using BM25
   */
  search(query: string, limit: number = 10): BM25Result[] {
    if (this.documents.length === 0) {
      return []
    }

    const queryTerms = this.tokenize(query)
    if (queryTerms.length === 0) {
      return []
    }

    const scores: Array<{ id: string; score: number; text: string; metadata?: any }> = []

    for (let i = 0; i < this.documents.length; i++) {
      const doc = this.documents[i]
      const docTerms = this.tokenize(doc.text)
      const termFrequencies = this.calculateTermFrequencies(docTerms)
      const docLength = this.documentLengths[i]

      let score = 0

      for (const term of queryTerms) {
        const tf = termFrequencies.get(term) || 0
        const df = this.documentFrequencies.get(term) || 0

        if (df === 0) continue

        const idf = Math.log(
          (this.documents.length - df + 0.5) / (df + 0.5) + 1
        )
        const numerator = tf * (this.k1 + 1)
        const denominator =
          tf + this.k1 * (1 - this.b + (this.b * docLength) / this.averageDocLength)

        score += idf * (numerator / denominator)
      }

      if (score > 0) {
        scores.push({
          id: doc.id,
          score,
          text: doc.text,
          metadata: doc.metadata,
        })
      }
    }

    // Sort by score descending and return top results
    return scores
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(result => ({
        id: result.id,
        score: this.normalizeScore(result.score),
        text: result.text,
        metadata: result.metadata,
      }))
  }

  /**
   * Tokenize text into terms
   */
  private tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(term => term.length > 2) // Filter out very short terms
  }

  /**
   * Calculate term frequencies in a document
   */
  private calculateTermFrequencies(terms: string[]): Map<string, number> {
    const frequencies = new Map<string, number>()
    for (const term of terms) {
      frequencies.set(term, (frequencies.get(term) || 0) + 1)
    }
    return frequencies
  }

  /**
   * Normalize BM25 score to 0-1 range
   */
  private normalizeScore(score: number): number {
    // Simple normalization - could be improved
    // BM25 scores are typically in a certain range, but this is a heuristic
    return Math.min(1, Math.max(0, score / 10))
  }

  /**
   * Clear all indexed documents
   */
  clear(): void {
    this.documents = []
    this.documentFrequencies.clear()
    this.documentLengths = []
    this.averageDocLength = 0
  }

  /**
   * Get document count
   */
  getDocumentCount(): number {
    return this.documents.length
  }
}
