/**
 * Semantic Chunking Service
 * Chunks text intelligently with token awareness and overlap
 */

import { nanoid } from 'nanoid'
import { getRAGConfig } from './config'

export interface Chunk {
  chunkId: string
  assetId: string
  text: string
  tokens: number
  pageNumber?: number
  sectionTitle?: string
  startIndex: number
  endIndex: number
  metadata?: {
    isTable?: boolean
    tableMarkdown?: string
    isDiagram?: boolean
    diagramType?: string
  }
}

export interface ChunkingOptions {
  assetId: string
  text: string
  fileName: string
  domain?: string
  userId: string
  projectId?: string
  pageNumber?: number
  metadata?: {
    isTable?: boolean
    tableMarkdown?: string
    isDiagram?: boolean
    diagramType?: string
  }
}

/**
 * Simple token counter (approximation)
 * Uses character-based estimation: ~4 chars per token
 * For production, consider using tiktoken or similar
 */
function estimateTokens(text: string): number {
  // Rough estimation: 1 token ≈ 4 characters
  // This is a simple fallback - for production, use tiktoken
  return Math.ceil(text.length / 4)
}

/**
 * Split text into sentences (simple approach)
 */
function splitIntoSentences(text: string): string[] {
  // Split by sentence endings, but preserve them
  const sentences: string[] = []
  const regex = /([.!?]+)\s+/g
  let lastIndex = 0
  let match

  while ((match = regex.exec(text)) !== null) {
    const sentence = text.substring(lastIndex, match.index + match[1].length).trim()
    if (sentence.length > 0) {
      sentences.push(sentence)
    }
    lastIndex = match.index + match[0].length
  }

  // Add remaining text
  const remaining = text.substring(lastIndex).trim()
  if (remaining.length > 0) {
    sentences.push(remaining)
  }

  // If no sentences found, split by newlines or return as single sentence
  if (sentences.length === 0) {
    return text.split(/\n+/).filter(s => s.trim().length > 0)
  }

  return sentences
}

export class ChunkingService {
  private config = getRAGConfig()

  /**
   * Chunk text semantically with overlap
   */
  async chunkText(options: ChunkingOptions): Promise<Chunk[]> {
    const { assetId, text, fileName, domain = 'general', userId, projectId, pageNumber, metadata } = options

    if (!text || text.trim().length === 0) {
      return []
    }

    const chunks: Chunk[] = []
    const chunkSize = this.config.chunkSize
    const overlap = this.config.chunkOverlap

    // If text is small enough, return as single chunk
    const totalTokens = estimateTokens(text)
    if (totalTokens <= chunkSize) {
      chunks.push({
        chunkId: `chunk_${nanoid()}`,
        assetId,
        text: text.trim(),
        tokens: totalTokens,
        pageNumber,
        startIndex: 0,
        endIndex: text.length,
        metadata,
      })
      return chunks
    }

    // Split into sentences for semantic chunking
    const sentences = splitIntoSentences(text)
    if (sentences.length === 0) {
      return []
    }

    let currentChunk: string[] = []
    let currentTokens = 0
    let startIndex = 0
    let chunkIndex = 0

    for (let i = 0; i < sentences.length; i++) {
      const sentence = sentences[i]
      const sentenceTokens = estimateTokens(sentence)

      // If adding this sentence would exceed chunk size, finalize current chunk
      if (currentTokens + sentenceTokens > chunkSize && currentChunk.length > 0) {
        // Create chunk
        const chunkText = currentChunk.join(' ').trim()
        chunks.push({
          chunkId: `chunk_${nanoid()}`,
          assetId,
          text: chunkText,
          tokens: currentTokens,
          pageNumber,
          startIndex,
          endIndex: startIndex + chunkText.length,
          metadata: chunkIndex === 0 ? metadata : undefined, // Only first chunk gets metadata
        })

        chunkIndex++

        // Start new chunk with overlap
        const overlapSentences: string[] = []
        let overlapTokens = 0

        // Add sentences from end of previous chunk for overlap
        for (let j = currentChunk.length - 1; j >= 0 && overlapTokens < overlap; j--) {
          const overlapSentence = currentChunk[j]
          const overlapSentenceTokens = estimateTokens(overlapSentence)
          if (overlapTokens + overlapSentenceTokens <= overlap) {
            overlapSentences.unshift(overlapSentence)
            overlapTokens += overlapSentenceTokens
          } else {
            break
          }
        }

        // Start new chunk with overlap
        currentChunk = [...overlapSentences, sentence]
        currentTokens = overlapTokens + sentenceTokens
        startIndex += chunkText.length - overlapSentences.join(' ').length
      } else {
        // Add sentence to current chunk
        currentChunk.push(sentence)
        currentTokens += sentenceTokens
      }
    }

    // Add final chunk if there's remaining content
    if (currentChunk.length > 0) {
      const chunkText = currentChunk.join(' ').trim()
      chunks.push({
        chunkId: `chunk_${nanoid()}`,
        assetId,
        text: chunkText,
        tokens: currentTokens,
        pageNumber,
        startIndex,
        endIndex: startIndex + chunkText.length,
        metadata: chunkIndex === 0 ? metadata : undefined,
      })
    }

    // Limit chunks per asset
    if (chunks.length > this.config.maxChunksPerAsset) {
      console.warn(`[ChunkingService] Asset ${assetId} has ${chunks.length} chunks, limiting to ${this.config.maxChunksPerAsset}`)
      return chunks.slice(0, this.config.maxChunksPerAsset)
    }

    console.log(`[ChunkingService] Created ${chunks.length} chunks for asset ${assetId} (${totalTokens} tokens total)`)
    return chunks
  }

  /**
   * Chunk text by pages (for PDFs)
   */
  async chunkByPages(
    text: string,
    pageCount: number,
    options: Omit<ChunkingOptions, 'text' | 'pageNumber'>
  ): Promise<Chunk[]> {
    // Simple page splitting - split by page markers or divide evenly
    const allChunks: Chunk[] = []

    // Try to detect page boundaries
    const pageMarkers = text.match(/\n\s*Page\s+\d+\s*\n/gi)
    
    if (pageMarkers && pageMarkers.length === pageCount - 1) {
      // Split by page markers
      const pages = text.split(/\n\s*Page\s+\d+\s*\n/gi)
      for (let i = 0; i < pages.length; i++) {
        const pageText = pages[i].trim()
        if (pageText.length > 0) {
          const pageChunks = await this.chunkText({
            ...options,
            text: pageText,
            pageNumber: i + 1,
          })
          allChunks.push(...pageChunks)
        }
      }
    } else {
      // Divide text evenly by page count
      const charsPerPage = Math.ceil(text.length / pageCount)
      for (let i = 0; i < pageCount; i++) {
        const start = i * charsPerPage
        const end = Math.min(start + charsPerPage, text.length)
        const pageText = text.substring(start, end).trim()
        
        if (pageText.length > 0) {
          const pageChunks = await this.chunkText({
            ...options,
            text: pageText,
            pageNumber: i + 1,
          })
          allChunks.push(...pageChunks)
        }
      }
    }

    return allChunks
  }

  /**
   * Preserve tables as single chunks
   */
  async chunkWithTablePreservation(
    text: string,
    tables: Array<{ markdown: string; rows: number; columns: number; page?: number }>,
    options: Omit<ChunkingService['chunkText'] extends (opts: infer T) => Promise<infer R> ? T : never, 'text'>
  ): Promise<Chunk[]> {
    const allChunks: Chunk[] = []
    let remainingText = text

    // Extract and preserve tables as single chunks
    for (const table of tables) {
      const tableMarkdown = table.markdown
      const tableIndex = remainingText.indexOf(tableMarkdown)

      if (tableIndex >= 0) {
        // Chunk text before table
        const textBeforeTable = remainingText.substring(0, tableIndex).trim()
        if (textBeforeTable.length > 0) {
          const beforeChunks = await this.chunkText({
            ...options,
            text: textBeforeTable,
            pageNumber: table.page,
          })
          allChunks.push(...beforeChunks)
        }

        // Add table as single chunk
        const tableTokens = estimateTokens(tableMarkdown)
        allChunks.push({
          chunkId: `chunk_${nanoid()}`,
          assetId: options.assetId,
          text: tableMarkdown,
          tokens: tableTokens,
          pageNumber: table.page || options.pageNumber,
          startIndex: tableIndex,
          endIndex: tableIndex + tableMarkdown.length,
          metadata: {
            isTable: true,
            tableMarkdown,
          },
        })

        // Remove processed text and table
        remainingText = remainingText.substring(tableIndex + tableMarkdown.length)
      }
    }

    // Chunk remaining text
    if (remainingText.trim().length > 0) {
      const remainingChunks = await this.chunkText({
        ...options,
        text: remainingText.trim(),
      })
      allChunks.push(...remainingChunks)
    }

    return allChunks
  }
}
