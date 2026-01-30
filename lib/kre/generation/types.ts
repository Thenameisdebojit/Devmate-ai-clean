/**
 * Generation Output Types
 */

export interface CitationReference {
  chunk_id: number
  source: string
  url?: string
  page?: number
  fileName?: string
}

export interface GroundedAnswer {
  answer: string
  citations: CitationReference[]
  confidence: number
  followups?: string[]
  metadata?: {
    modelUsed?: string
    tokenCount?: number
    retryCount?: number
    fallbackUsed?: boolean
    fallbackReason?: string
  }
}

export interface GenerationInput {
  question: string
  context: Array<{
    id: number
    text: string
    source: string
    url?: string
    page?: number
    fileName?: string
  }>
  queryType?: 'factual' | 'code' | 'explanation' | 'search' | 'mixed'
}

export interface ValidationResult {
  valid: boolean
  error?: string
  parsed?: GroundedAnswer
}

export interface ModelConfig {
  name: string
  provider: 'openai' | 'google' | 'anthropic'
  model: string
  temperature: number
  maxTokens: number
  supportsStructuredOutput: boolean
}
