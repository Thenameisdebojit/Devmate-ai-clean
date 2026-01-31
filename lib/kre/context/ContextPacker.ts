/**
 * Context Packer
 * Compresses similar chunks, summarizes long ones, fits into token budget
 */

import { ContextChunk } from '../ContextChunk'
import { getKREConfig } from '../config'
import { ModelRouter } from '../generation/ModelRouter'
import { ModelConfig } from '../generation/types'
import { NormalizedQuery } from '../types'

export interface PackingResult {
  chunks: ContextChunk[]
  tokenCount: number
  compressed: number
  summarized: number
}

export class ContextPacker {
  private config = getKREConfig()
  private maxTokens: number = 8000 // Default context budget
  private avgTokensPerChunk: number = 200 // Estimate
  private modelRouter: ModelRouter

  constructor() {
    this.modelRouter = new ModelRouter()
  }

  /**
   * Pack chunks into token budget
   */
  async pack(chunks: ContextChunk[], maxTokens?: number): Promise<PackingResult> {
    const budget = maxTokens || this.maxTokens
    const targetChunks = Math.floor(budget / this.avgTokensPerChunk)

    if (chunks.length <= targetChunks) {
      // Already within budget
      const tokenCount = this.estimateTokens(chunks)
      return {
        chunks,
        tokenCount,
        compressed: 0,
        summarized: 0,
      }
    }

    // Take top N chunks
    let packed = chunks.slice(0, targetChunks)
    let compressed = 0
    let summarized = 0

    // Compress similar chunks
    packed = await this.compressSimilar(packed)
    compressed = chunks.length - packed.length

    // Summarize long chunks if still over budget
    let tokenCount = this.estimateTokens(packed)
    if (tokenCount > budget) {
      packed = await this.summarizeLongChunks(packed, budget)
      summarized = packed.filter(c => c.metadata.summarized).length
      tokenCount = this.estimateTokens(packed)
    }

    console.log(
      `[ContextPacker] Packed ${chunks.length} → ${packed.length} chunks (${tokenCount} tokens, compressed: ${compressed}, summarized: ${summarized})`
    )

    return {
      chunks: packed,
      tokenCount,
      compressed,
      summarized,
    }
  }

  /**
   * Compress similar chunks by merging them
   */
  private async compressSimilar(chunks: ContextChunk[]): Promise<ContextChunk[]> {
    const compressed: ContextChunk[] = []
    const used = new Set<number>()

    for (let i = 0; i < chunks.length; i++) {
      if (used.has(i)) continue

      let merged = chunks[i]
      const similar: number[] = []

      // Find similar chunks
      for (let j = i + 1; j < chunks.length; j++) {
        if (used.has(j)) continue

        if (this.areSimilar(merged, chunks[j])) {
          similar.push(j)
        }
      }

      // Merge similar chunks
      if (similar.length > 0) {
        const toMerge = [merged, ...similar.map(idx => chunks[idx])]
        merged = this.mergeChunks(toMerge)
        similar.forEach(idx => used.add(idx))
      }

      compressed.push(merged)
      used.add(i)
    }

    return compressed
  }

  /**
   * Check if two chunks are similar enough to merge
   */
  private areSimilar(chunk1: ContextChunk, chunk2: ContextChunk): boolean {
    // Must be from same source
    if (chunk1.source !== chunk2.source) return false

    // Must have similar content (simple overlap check)
    const words1 = new Set(chunk1.content.toLowerCase().split(/\s+/))
    const words2 = new Set(chunk2.content.toLowerCase().split(/\s+/))

    const intersection = new Set([...words1].filter(x => words2.has(x)))
    const union = new Set([...words1, ...words2])

    const similarity = union.size > 0 ? intersection.size / union.size : 0
    return similarity > 0.5 // 50% word overlap
  }

  /**
   * Merge multiple chunks into one
   */
  private mergeChunks(chunks: ContextChunk[]): ContextChunk {
    if (chunks.length === 1) return chunks[0]

    // Combine content (deduplicate sentences)
    const sentences = new Set<string>()
    for (const chunk of chunks) {
      const chunkSentences = chunk.content.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 0)
      chunkSentences.forEach(s => sentences.add(s))
    }

    const mergedContent = Array.from(sentences).join('. ') + '.'

    // Use highest confidence and authority
    const maxConfidence = Math.max(...chunks.map(c => c.confidence))
    const maxAuthority = Math.max(...chunks.map(c => c.metadata.authorityScore || 0.5))

    // Combine metadata
    const mergedMetadata = {
      ...chunks[0].metadata,
      authorityScore: maxAuthority,
      mergedFrom: chunks.length,
    }

    return {
      ...chunks[0],
      content: mergedContent,
      confidence: maxConfidence,
      metadata: mergedMetadata,
    }
  }

  /**
   * Summarize long chunks to fit budget
   */
  private async summarizeLongChunks(chunks: ContextChunk[], budget: number): Promise<ContextChunk[]> {
    const summarized: ContextChunk[] = []
    let currentTokens = 0

    for (const chunk of chunks) {
      const chunkTokens = this.estimateChunkTokens(chunk)
      const remainingBudget = budget - currentTokens

      if (currentTokens + chunkTokens <= budget) {
        // Fits in budget
        summarized.push(chunk)
        currentTokens += chunkTokens
      } else if (remainingBudget > 100) {
        // Can fit summarized version - use LLM summarization
        const originalTokens = this.estimateChunkTokens(chunk)
        const summary = await this.summarizeWithLLM(chunk.content, remainingBudget)
        const summaryTokens = this.estimateChunkTokens({ content: summary } as ContextChunk)
        const compressionRatio = summaryTokens / originalTokens
        
        console.log('[ContextPacker]', JSON.stringify({
          stage: 'summarization',
          originalTokens,
          compressedTokens: summaryTokens,
          compressionRatio: compressionRatio.toFixed(2),
          citationsPreserved: this.countCitationMarkers(chunk.content) === this.countCitationMarkers(summary),
          timestamp: Date.now()
        }))
        
        summarized.push({
          ...chunk,
          content: summary,
          metadata: {
            ...chunk.metadata,
            summarized: true,
            originalLength: chunk.content.length,
            originalTokens,
            compressedTokens: summaryTokens,
            compressionRatio,
          },
        })
        currentTokens += summaryTokens
      }
      // Otherwise, skip this chunk
    }

    return summarized
  }

  /**
   * Summarize text using LLM (preserves facts and citations)
   */
  private async summarizeWithLLM(text: string, maxTokens: number): Promise<string> {
    const originalTokens = this.estimateChunkTokens({ content: text } as ContextChunk)
    
    // If text is already within budget, return as-is
    if (originalTokens <= maxTokens) {
      return text
    }

    try {
      // Select cost-efficient model for summarization (prefer Gemini Flash)
      const hasGemini = !!process.env.GEMINI_API_KEY
      const hasOpenAI = !!process.env.OPENAI_API_KEY
      
      let modelConfig: ModelConfig
      if (hasGemini) {
        modelConfig = {
          name: 'gemini-2.0-flash-exp',
          provider: 'google',
          model: 'gemini-2.0-flash-exp',
          temperature: 0.1, // Low temperature for factual summarization
          maxTokens: maxTokens,
          supportsStructuredOutput: false,
        }
      } else if (hasOpenAI) {
        modelConfig = {
          name: 'gpt-4o-mini',
          provider: 'openai',
          model: 'gpt-4o-mini',
          temperature: 0.1,
          maxTokens: maxTokens,
          supportsStructuredOutput: false,
        }
      } else {
        throw new Error('No LLM available for summarization')
      }

      // Build summarization prompt
      const prompt = this.buildSummarizationPrompt(text, maxTokens)
      
      // Call LLM
      const summary = await this.callLLM(modelConfig, prompt)
      
      // Verify citation markers are preserved
      const originalMarkers = this.countCitationMarkers(text)
      const summaryMarkers = this.countCitationMarkers(summary)
      
      if (originalMarkers > 0 && summaryMarkers < originalMarkers) {
        console.warn(`[ContextPacker] Citation markers lost: ${originalMarkers} → ${summaryMarkers}, attempting to restore`)
        // Try to restore citation markers (simple heuristic)
        const restored = this.restoreCitationMarkers(text, summary)
        return restored
      }
      
      return summary
    } catch (error: any) {
      console.error('[ContextPacker] LLM summarization failed, falling back to truncation:', error.message)
      // Fallback to truncation with warning
      return this.summarizeTextFallback(text, maxTokens)
    }
  }

  /**
   * Build summarization prompt that preserves facts and citations
   */
  private buildSummarizationPrompt(text: string, targetTokens: number): string {
    return `You are a fact-preserving summarizer. Summarize the following text while:
- Preserving ALL factual claims, numbers, dates, and statistics
- Preserving citation markers like [cite_1], [cite_2], [cite_3] exactly as they appear
- Maintaining key technical terms, proper nouns, and domain-specific vocabulary
- Compressing to approximately ${targetTokens} tokens (be concise but complete)
- Keeping the summary coherent, readable, and logically structured
- Do NOT add new information or interpretation
- Do NOT remove citation markers

Original text:
${text}

Provide a concise summary that preserves all facts and citations.`
  }

  /**
   * Call LLM for summarization
   */
  private async callLLM(modelConfig: ModelConfig, prompt: string): Promise<string> {
    if (modelConfig.provider === 'openai') {
      const OpenAI = (await import('openai')).default
      const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
      
      const response = await openai.chat.completions.create({
        model: modelConfig.model,
        messages: [
          {
            role: 'system',
            content: 'You are a fact-preserving summarizer. Your summaries maintain all factual information and citation markers.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: modelConfig.temperature,
        max_tokens: modelConfig.maxTokens,
      })
      
      return response.choices[0]?.message?.content || ''
    } else if (modelConfig.provider === 'google') {
      const { GoogleGenerativeAI } = await import('@google/generative-ai')
      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)
      
      const geminiModel = genAI.getGenerativeModel({
        model: modelConfig.model,
        generationConfig: {
          temperature: modelConfig.temperature,
          maxOutputTokens: modelConfig.maxTokens,
        },
      })
      
      const result = await geminiModel.generateContent(prompt)
      const response = await result.response
      
      return response.text()
    } else {
      throw new Error(`Unsupported model provider: ${modelConfig.provider}`)
    }
  }

  /**
   * Count citation markers in text
   */
  private countCitationMarkers(text: string): number {
    const matches = text.match(/\[cite_\d+\]/g)
    return matches ? matches.length : 0
  }

  /**
   * Restore citation markers in summary (simple heuristic)
   */
  private restoreCitationMarkers(original: string, summary: string): string {
    // Extract all citation markers from original
    const originalMarkers = original.match(/\[cite_\d+\]/g) || []
    const uniqueMarkers = [...new Set(originalMarkers)]
    
    // If summary doesn't have markers, try to add them back at sentence boundaries
    if (this.countCitationMarkers(summary) === 0 && uniqueMarkers.length > 0) {
      // Simple heuristic: add first marker after first sentence
      const sentences = summary.split(/[.!?]+/).filter(s => s.trim().length > 0)
      if (sentences.length > 0) {
        return sentences[0] + ` ${uniqueMarkers[0]}` + (sentences.length > 1 ? '. ' + sentences.slice(1).join('. ') : '')
      }
    }
    
    return summary
  }

  /**
   * Fallback summarization (truncation) when LLM fails
   */
  private summarizeTextFallback(text: string, maxTokens: number): string {
    const maxChars = maxTokens * 4 // Rough estimate: 1 token ≈ 4 chars

    if (text.length <= maxChars) {
      return text
    }

    // Extract key sentences (first, last, and those with important keywords)
    const sentences = text.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 0)

    if (sentences.length <= 3) {
      // Too few sentences, just truncate
      return text.substring(0, maxChars) + '...'
    }

    // Take first sentence, last sentence, and middle sentences if space allows
    const keySentences = [
      sentences[0], // First
      ...sentences.slice(1, -1).slice(0, 3), // Middle (up to 3)
      sentences[sentences.length - 1], // Last
    ]

    let summary = keySentences.join('. ') + '.'
    if (summary.length > maxChars) {
      summary = summary.substring(0, maxChars) + '...'
    }

    return summary
  }

  /**
   * Estimate token count for chunks
   */
  private estimateTokens(chunks: ContextChunk[]): number {
    return chunks.reduce((sum, chunk) => sum + this.estimateChunkTokens(chunk), 0)
  }

  /**
   * Estimate tokens for a single chunk
   */
  private estimateChunkTokens(chunk: ContextChunk): number {
    // Rough estimate: 1 token ≈ 4 characters
    return Math.ceil(chunk.content.length / 4)
  }
}
