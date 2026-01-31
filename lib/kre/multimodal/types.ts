/**
 * Multimodal Answer Types
 */

import { CitationReference } from '../generation/types'

export type AnswerFormat = 'text' | 'pdf' | 'images' | 'all'

export interface TextAnswer {
  markdown: string
  html?: string
  citations: CitationReference[]
  followups?: string[]
  confidence: number
}

export interface PDFAnswer {
  url: string
  buffer?: Buffer // For direct download
  pageCount: number
  toc: TableOfContents
  references: CitationReference[]
  metadata: {
    title: string
    author?: string
    generatedAt: Date
  }
}

export interface TableOfContents {
  sections: Array<{
    title: string
    page: number
    level: number
  }>
}

export interface ImageAnswer {
  url: string
  caption: string
  source: string
  citationId: string
  thumbnailUrl?: string
  metadata?: {
    width?: number
    height?: number
    type?: 'diagram' | 'chart' | 'screenshot' | 'photo'
  }
}

export interface MultimodalAnswer {
  text: TextAnswer
  pdf?: PDFAnswer
  images: ImageAnswer[]
  confidence: number
  citations?: CitationReference[]
  followups?: string[]
  metadata: {
    generatedAt: Date
    formats: AnswerFormat[]
    query: string
    pdfGenerated?: boolean
    imageCount?: number
  }
}
