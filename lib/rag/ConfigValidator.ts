/**
 * Configuration Validator
 * Validates RAG system configuration on startup
 */

import { validateEmbeddingConfig } from './EmbeddingConfig'

export interface ValidationResult {
  valid: boolean
  errors: string[]
  warnings: string[]
}

export async function validateRAGConfig(): Promise<ValidationResult> {
  const errors: string[] = []
  const warnings: string[] = []

  // Validate embedding configuration
  const embeddingValidation = validateEmbeddingConfig()
  if (!embeddingValidation.valid) {
    errors.push(`Embedding config: ${embeddingValidation.error}`)
  }

  // Validate MongoDB connection
  try {
    const { connectDB } = await import('@/lib/mongodb')
    await connectDB()
  } catch (error: any) {
    errors.push(`MongoDB connection: ${error.message}`)
  }

  // Validate environment variables
  const requiredEnvVars = ['GEMINI_API_KEY']
  for (const envVar of requiredEnvVars) {
    if (!process.env[envVar]) {
      warnings.push(`Environment variable ${envVar} is not set`)
    }
  }

  // Check optional environment variables
  if (!process.env.RAG_ASSETS_PATH) {
    warnings.push('RAG_ASSETS_PATH not set, using default: .devmate/rag/assets')
  }

  if (!process.env.VECTOR_SEARCH_INDEX_NAME) {
    warnings.push('VECTOR_SEARCH_INDEX_NAME not set, using default: rag_embeddings_index')
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  }
}

export function logValidationResult(result: ValidationResult) {
  if (result.errors.length > 0) {
    console.error('[ConfigValidator] Configuration errors:')
    result.errors.forEach((error) => console.error(`  ❌ ${error}`))
  }

  if (result.warnings.length > 0) {
    console.warn('[ConfigValidator] Configuration warnings:')
    result.warnings.forEach((warning) => console.warn(`  ⚠️  ${warning}`))
  }

  if (result.valid) {
    console.log('[ConfigValidator] ✅ Configuration is valid')
  }
}
