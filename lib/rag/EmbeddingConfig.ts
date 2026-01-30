/**
 * Embedding Configuration
 * Centralized configuration for embedding models
 */

export interface EmbeddingConfig {
  provider: 'google' | 'openai' | 'local'
  model: string
  dimension: number
  apiKey?: string
}

export function getEmbeddingConfig(): EmbeddingConfig {
  const provider = (process.env.EMBEDDING_PROVIDER || 'google').toLowerCase() as 'google' | 'openai' | 'local'

  switch (provider) {
    case 'openai':
      return {
        provider: 'openai',
        model: process.env.EMBEDDING_MODEL || 'text-embedding-3-small',
        dimension: parseInt(process.env.EMBEDDING_DIMENSION || '1536'),
        apiKey: process.env.OPENAI_API_KEY,
      }
    
    case 'local':
      return {
        provider: 'local',
        model: process.env.EMBEDDING_MODEL || 'sentence-transformers',
        dimension: parseInt(process.env.EMBEDDING_DIMENSION || '768'),
      }
    
    case 'google':
    default:
      return {
        provider: 'google',
        model: process.env.EMBEDDING_MODEL || 'text-embedding-004',
        dimension: parseInt(process.env.EMBEDDING_DIMENSION || '768'),
        apiKey: process.env.GEMINI_API_KEY,
      }
  }
}

export function validateEmbeddingConfig(): { valid: boolean; error?: string } {
  const config = getEmbeddingConfig()

  if (config.provider === 'google' && !config.apiKey) {
    return {
      valid: false,
      error: 'GEMINI_API_KEY is required for Google embeddings',
    }
  }

  if (config.provider === 'openai' && !config.apiKey) {
    return {
      valid: false,
      error: 'OPENAI_API_KEY is required for OpenAI embeddings',
    }
  }

  if (config.dimension <= 0) {
    return {
      valid: false,
      error: 'EMBEDDING_DIMENSION must be greater than 0',
    }
  }

  return { valid: true }
}
