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
    // Phase 3: Trust metrics from backend
    hallucinationScore?: number // 0-1, lower is better
    consensusScore?: number // 0-1, fraction of sources agreeing
    confidenceLevel?: 'low' | 'medium' | 'high' // From hallucination scoring service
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
  provider: 'openai' | 'google' | 'anthropic' | 'vllm'
  model: string
  temperature: number
  maxTokens: number
  supportsStructuredOutput: boolean
}
