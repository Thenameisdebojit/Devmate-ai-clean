/**
 * Model Router
 * Routes queries to appropriate models based on query type
 */

import { ModelConfig, GenerationInput } from './types'
import { NormalizedQuery } from '../types'

export class ModelRouter {
  /**
   * Select appropriate model for query
   */
  selectModel(
    input: GenerationInput,
    normalizedQuery: NormalizedQuery
  ): ModelConfig {
    // Check available API keys
    const hasOpenAI = !!process.env.OPENAI_API_KEY
    const hasGemini = !!process.env.GEMINI_API_KEY
    const hasAnthropic = !!process.env.ANTHROPIC_API_KEY
    
    console.log('[ModelRouter]', JSON.stringify({
      stage: 'model_selection',
      intent: normalizedQuery.intent,
      hasOpenAI,
      hasGemini,
      hasAnthropic,
      timestamp: Date.now()
    }))

    // Route based on query type
    switch (normalizedQuery.intent) {
      case 'code':
        // Code queries: prefer GPT (better at code synthesis)
        if (hasOpenAI) {
          const model = {
            name: 'gpt-4o',
            provider: 'openai' as const,
            model: 'gpt-4o',
            temperature: 0.1,
            maxTokens: 2000,
            supportsStructuredOutput: true,
          }
          console.log('[ModelRouter] Selected:', model.name)
          return model
        }
        // Fallback to Gemini
        if (hasGemini) {
          return {
            name: 'gemini-2.0-flash-exp',
            provider: 'google',
            model: 'gemini-2.0-flash-exp',
            temperature: 0.2,
            maxTokens: 2000,
            supportsStructuredOutput: false,
          }
        }
        break

      case 'explanation':
      case 'factual':
        // Explanations: prefer Gemini (better reasoning)
        if (hasGemini) {
          return {
            name: 'gemini-2.0-flash-exp',
            provider: 'google',
            model: 'gemini-2.0-flash-exp',
            temperature: 0.2,
            maxTokens: 2000,
            supportsStructuredOutput: false,
          }
        }
        // Fallback to GPT
        if (hasOpenAI) {
          return {
            name: 'gpt-4o',
            provider: 'openai',
            model: 'gpt-4o',
            temperature: 0.2,
            maxTokens: 2000,
            supportsStructuredOutput: true,
          }
        }
        break

      case 'search':
      case 'mixed':
      default:
        // Default: use GPT (good balance)
        if (hasOpenAI) {
          return {
            name: 'gpt-4o',
            provider: 'openai',
            model: 'gpt-4o',
            temperature: 0.2,
            maxTokens: 2000,
            supportsStructuredOutput: true,
          }
        }
        // Fallback to Gemini
        if (hasGemini) {
          return {
            name: 'gemini-2.0-flash-exp',
            provider: 'google',
            model: 'gemini-2.0-flash-exp',
            temperature: 0.2,
            maxTokens: 2000,
            supportsStructuredOutput: false,
          }
        }
        break
    }

    // No models available - throw error
    throw new Error('No AI models available. Configure OPENAI_API_KEY or GEMINI_API_KEY.')
  }

  /**
   * Get fallback model
   */
  getFallbackModel(currentModel: ModelConfig): ModelConfig | null {
    const hasOpenAI = !!process.env.OPENAI_API_KEY
    const hasGemini = !!process.env.GEMINI_API_KEY

    // If current is OpenAI, fallback to Gemini
    if (currentModel.provider === 'openai' && hasGemini) {
      return {
        name: 'gemini-2.0-flash-exp',
        provider: 'google',
        model: 'gemini-2.0-flash-exp',
        temperature: 0.2,
        maxTokens: 2000,
        supportsStructuredOutput: false,
      }
    }

    // If current is Gemini, fallback to OpenAI
    if (currentModel.provider === 'google' && hasOpenAI) {
      return {
        name: 'gpt-4o',
        provider: 'openai',
        model: 'gpt-4o',
        temperature: 0.2,
        maxTokens: 2000,
        supportsStructuredOutput: true,
      }
    }

    return null
  }
}
