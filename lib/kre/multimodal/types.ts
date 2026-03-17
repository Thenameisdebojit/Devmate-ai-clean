/**
 * Multimodal Answer Types
 */

import { CitationReference } from '../generation/types'

export type AnswerFormat = 'text' | 'pdf' | 'images' | 'audio' | 'all'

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

export interface AudioAnswer {
  transcription: string
  language?: string
  duration?: number
  segments?: Array<{
    start: number
    end: number
    text: string
  }>
  confidence?: number
  provider: 'openai' | 'local-whisper'
}

export interface MultimodalAnswer {
  text: TextAnswer
  pdf?: PDFAnswer
  images: ImageAnswer[]
  audio?: AudioAnswer
  confidence: number
  citations?: CitationReference[]
  followups?: string[]
  metadata: {
    generatedAt: Date
    formats: AnswerFormat[]
    query: string
    pdfGenerated?: boolean
    imageCount?: number
    audioTranscribed?: boolean
  }
}
