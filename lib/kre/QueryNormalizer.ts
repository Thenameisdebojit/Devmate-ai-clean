/**
 * Query Normalizer - Extracts intent, expands keywords, generates sub-queries
 */

import { NormalizedQuery } from './types'
import { GoogleGenerativeAI } from '@google/generative-ai'

export class QueryNormalizer {
  private genAI: GoogleGenerativeAI | null = null

  constructor() {
    const apiKey = process.env.GEMINI_API_KEY
    if (apiKey) {
      this.genAI = new GoogleGenerativeAI(apiKey)
    }
  }

  /**
   * Normalize a user query
   */
  async normalize(query: string): Promise<NormalizedQuery> {
    // Extract keywords first (fast, no LLM)
    const keywords = this.extractKeywords(query)
    const synonyms = await this.generateSynonyms(keywords)

    // Use LLM for intent extraction if available
    let intent: NormalizedQuery['intent'] = 'factual'
    let topic = query
    let depth: NormalizedQuery['depth'] = 'basic'
    let domains: string[] = []
    let queryType: NormalizedQuery['queryType'] = 'factual'

    if (this.genAI) {
      try {
        const analysis = await this.analyzeIntent(query)
        intent = analysis.intent
        topic = analysis.topic
        depth = analysis.depth
        domains = analysis.domains
        queryType = analysis.queryType
      } catch (error: any) {
        console.warn('[QueryNormalizer] LLM analysis failed, using heuristics:', error.message)
        // Fallback to heuristics
        intent = this.heuristicIntent(query)
        queryType = this.heuristicQueryType(query)
      }
    } else {
      // No LLM available, use heuristics only
      intent = this.heuristicIntent(query)
      queryType = this.heuristicQueryType(query)
    }

    // Generate sub-queries
    const subQueries = this.generateSubQueries(query, keywords, synonyms)

    return {
      originalQuery: query,
      intent,
      topic,
      depth,
      domains,
      keywords,
      synonyms,
      subQueries,
      queryType,
    }
  }

  /**
   * Extract keywords from query
   */
  private extractKeywords(query: string): string[] {
    // Remove stop words and extract meaningful keywords
    const stopWords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
      'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
      'will', 'would', 'should', 'could', 'may', 'might', 'must', 'can', 'this', 'that', 'these', 'those',
      'what', 'which', 'who', 'whom', 'where', 'when', 'why', 'how',
    ])

    const words = query
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(word => word.length > 2 && !stopWords.has(word))

    // Remove duplicates
    return Array.from(new Set(words))
  }

  /**
   * Generate synonyms using LLM or heuristics
   */
  private async generateSynonyms(keywords: string[]): Promise<string[]> {
    if (keywords.length === 0) return []

    if (this.genAI) {
      try {
        const model = this.genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' })
        const prompt = `Generate 2-3 synonyms for each of these keywords: ${keywords.join(', ')}. Return only the synonyms, comma-separated, no explanations.`

        const result = await model.generateContent(prompt)
        const response = await result.response
        const text = response.text().trim()

        // Parse synonyms
        const synonyms = text
          .split(',')
          .map(s => s.trim())
          .filter(s => s.length > 0)

        return synonyms.slice(0, keywords.length * 3) // Limit to reasonable number
      } catch (error: any) {
        console.warn('[QueryNormalizer] Synonym generation failed:', error.message)
      }
    }

    // Fallback: return empty (no synonyms)
    return []
  }

  /**
   * Analyze query intent using LLM
   */
  private async analyzeIntent(query: string): Promise<{
    intent: NormalizedQuery['intent']
    topic: string
    depth: NormalizedQuery['depth']
    domains: string[]
    queryType: NormalizedQuery['queryType']
  }> {
    if (!this.genAI) {
      throw new Error('Gemini API not available')
    }

    const model = this.genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' })
    const prompt = `Analyze this query and extract:
1. Intent: factual, code, explanation, search, or mixed
2. Main topic (1-3 words)
3. Depth: basic, intermediate, or advanced
4. Domains (e.g., ml, web, general) - comma-separated
5. Query type: factual, code, or explanation

Query: "${query}"

Respond in JSON format:
{
  "intent": "factual",
  "topic": "main topic",
  "depth": "basic",
  "domains": ["domain1", "domain2"],
  "queryType": "factual"
}`

    const result = await model.generateContent(prompt)
    const response = await result.response
    const text = response.text().trim()

    // Try to parse JSON
    try {
      // Remove markdown code blocks if present
      const jsonText = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim()
      const parsed = JSON.parse(jsonText)

      return {
        intent: parsed.intent || 'factual',
        topic: parsed.topic || query,
        depth: parsed.depth || 'basic',
        domains: Array.isArray(parsed.domains) ? parsed.domains : [],
        queryType: parsed.queryType || 'factual',
      }
    } catch (parseError) {
      // Fallback parsing
      console.warn('[QueryNormalizer] Failed to parse LLM response, using heuristics')
      return {
        intent: this.heuristicIntent(query),
        topic: query,
        depth: 'basic',
        domains: [],
        queryType: this.heuristicQueryType(query),
      }
    }
  }

  /**
   * Heuristic intent detection
   */
  private heuristicIntent(query: string): NormalizedQuery['intent'] {
    const lower = query.toLowerCase()

    if (lower.includes('how to') || lower.includes('explain') || lower.includes('what is')) {
      return 'explanation'
    }
    if (lower.includes('code') || lower.includes('function') || lower.includes('class') || lower.includes('implement')) {
      return 'code'
    }
    if (lower.includes('search') || lower.includes('find') || lower.includes('where')) {
      return 'search'
    }
    if (lower.includes('?') && (lower.includes('and') || lower.includes('compare'))) {
      return 'mixed'
    }

    return 'factual'
  }

  /**
   * Heuristic query type detection
   */
  private heuristicQueryType(query: string): NormalizedQuery['queryType'] {
    const lower = query.toLowerCase()

    if (lower.includes('code') || lower.includes('function') || lower.includes('class') || lower.includes('implement')) {
      return 'code'
    }
    if (lower.includes('explain') || lower.includes('how') || lower.includes('why')) {
      return 'explanation'
    }

    return 'factual'
  }

  /**
   * Generate sub-queries for complex queries
   */
  private generateSubQueries(originalQuery: string, keywords: string[], synonyms: string[]): string[] {
    const subQueries: string[] = []

    // If query has multiple parts (and/or), split them
    if (originalQuery.includes(' and ')) {
      const parts = originalQuery.split(' and ')
      subQueries.push(...parts.map(p => p.trim()))
    }

    // Generate keyword-based sub-queries
    if (keywords.length > 3) {
      // Split into groups of 2-3 keywords
      for (let i = 0; i < keywords.length; i += 2) {
        const group = keywords.slice(i, i + 2)
        if (group.length > 0) {
          subQueries.push(group.join(' '))
        }
      }
    }

    // Add synonym-based queries
    if (synonyms.length > 0 && keywords.length > 0) {
      synonyms.slice(0, 3).forEach(synonym => {
        subQueries.push(`${keywords[0]} ${synonym}`)
      })
    }

    // If no sub-queries generated, return original
    if (subQueries.length === 0) {
      return [originalQuery]
    }

    // Deduplicate and limit
    return Array.from(new Set(subQueries)).slice(0, 5)
  }
}
