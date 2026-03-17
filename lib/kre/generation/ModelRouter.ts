/**
 * Model Router
 * Routes queries to appropriate models based on query type
 */

import { ModelConfig, GenerationInput } from './types'
import { NormalizedQuery } from '../types'
import { VLLMClient } from '../inference/VLLMClient'

export interface ModelRouterOptions {
  thinkingEnabled?: boolean
}

export class ModelRouter {
  /**
   * Select appropriate model for query
   * When thinkingEnabled is true, prefers reasoning-capable models (e.g. o1-mini) where configured.
   */
  selectModel(
    input: GenerationInput,
    normalizedQuery: NormalizedQuery,
    options?: ModelRouterOptions
  ): ModelConfig {
    const thinkingEnabled = options?.thinkingEnabled === true

    // Check available models
    const hasVLLM = VLLMClient.isEnabled()
    const hasOpenAI = !!process.env.OPENAI_API_KEY
    const hasGemini = !!process.env.GEMINI_API_KEY
    const hasAnthropic = !!process.env.ANTHROPIC_API_KEY

    // Reasoning model IDs (env overrides, align with aiOrchestrator / providerExecution)
    const openAIReasoningModel =
      process.env.OPENAI_GPT52_REASONING_MODEL ||
      process.env.OPENAI_GPT51_REASONING_MODEL ||
      'o1-mini'

    const openAIModelConfig = (reasoning: boolean): ModelConfig => ({
      name: reasoning ? openAIReasoningModel : (process.env.OPENAI_GPT52_MODEL || 'gpt-4o'),
      provider: 'openai',
      model: reasoning ? openAIReasoningModel : (process.env.OPENAI_GPT52_MODEL || 'gpt-4o'),
      temperature: reasoning ? 0.1 : 0.2,
      maxTokens: reasoning ? 8192 : 2000,
      supportsStructuredOutput: !reasoning,
    })

    console.log('[ModelRouter]', JSON.stringify({
      stage: 'model_selection',
      intent: normalizedQuery.intent,
      hasVLLM,
      hasOpenAI,
      hasGemini,
      hasAnthropic,
      timestamp: Date.now()
    }))

    // Route based on query type
    switch (normalizedQuery.intent) {
      case 'code':
        // Code queries: prefer vLLM (cost-effective) or GPT
        if (hasVLLM) {
          return {
            name: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
            provider: 'vllm',
            model: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
            temperature: 0.1,
            maxTokens: 2000,
            supportsStructuredOutput: false,
          }
        }
        // Fallback to GPT
        if (hasOpenAI) {
          const model = openAIModelConfig(thinkingEnabled)
          model.temperature = 0.1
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
        // Explanations: prefer GPT-4o (or reasoning model when Thinking on), fallback to vLLM or Gemini
        if (hasOpenAI) {
          return openAIModelConfig(thinkingEnabled)
        }
        // Fallback to vLLM
        if (hasVLLM) {
          return {
            name: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
            provider: 'vllm',
            model: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
            temperature: 0.2,
            maxTokens: 2000,
            supportsStructuredOutput: false,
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
        // Default: when Thinking on prefer OpenAI reasoning; else prefer vLLM (cost-effective), then GPT or Gemini
        if (thinkingEnabled && hasOpenAI) {
          return openAIModelConfig(true)
        }
        if (hasVLLM) {
          return {
            name: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
            provider: 'vllm',
            model: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
            temperature: 0.2,
            maxTokens: 2000,
            supportsStructuredOutput: false,
          }
        }
        // Fallback to GPT
        if (hasOpenAI) {
          return openAIModelConfig(thinkingEnabled)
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
        // Fallback to Anthropic
        if (hasAnthropic) {
          return {
            name: process.env.ANTHROPIC_DEFAULT_MODEL || 'claude-sonnet-4-20250514',
            provider: 'anthropic',
            model: process.env.ANTHROPIC_DEFAULT_MODEL || 'claude-sonnet-4-20250514',
            temperature: 0.2,
            maxTokens: 2000,
            supportsStructuredOutput: false,
          }
        }
        break
    }

    // No models available - throw error
    throw new Error('No AI models available. Configure OPENAI_API_KEY, GEMINI_API_KEY, ANTHROPIC_API_KEY, or VLLM_URL.')
  }

  /**
   * Get fallback model
   */
  getFallbackModel(currentModel: ModelConfig): ModelConfig | null {
    const hasVLLM = VLLMClient.isEnabled()
    const hasOpenAI = !!process.env.OPENAI_API_KEY
    const hasGemini = !!process.env.GEMINI_API_KEY
    const hasAnthropic = !!process.env.ANTHROPIC_API_KEY

    const anthropicConfig = (): ModelConfig => ({
      name: process.env.ANTHROPIC_DEFAULT_MODEL || 'claude-sonnet-4-20250514',
      provider: 'anthropic',
      model: process.env.ANTHROPIC_DEFAULT_MODEL || 'claude-sonnet-4-20250514',
      temperature: 0.2,
      maxTokens: 2000,
      supportsStructuredOutput: false,
    })

    // If current is vLLM, fallback to OpenAI, Gemini, or Anthropic
    if (currentModel.provider === 'vllm') {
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
      if (hasAnthropic) return anthropicConfig()
    }

    // If current is OpenAI, fallback to vLLM, Gemini, or Anthropic
    if (currentModel.provider === 'openai') {
      if (hasVLLM) {
        return {
          name: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
          provider: 'vllm',
          model: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
          temperature: 0.2,
          maxTokens: 2000,
          supportsStructuredOutput: false,
        }
      }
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
      if (hasAnthropic) return anthropicConfig()
    }

    // If current is Gemini, fallback to vLLM, OpenAI, or Anthropic
    if (currentModel.provider === 'google') {
      if (hasVLLM) {
        return {
          name: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
          provider: 'vllm',
          model: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
          temperature: 0.2,
          maxTokens: 2000,
          supportsStructuredOutput: false,
        }
      }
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
      if (hasAnthropic) return anthropicConfig()
    }

    // If current is Anthropic, fallback to OpenAI, Gemini, or vLLM
    if (currentModel.provider === 'anthropic') {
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
      if (hasVLLM) {
        return {
          name: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
          provider: 'vllm',
          model: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
          temperature: 0.2,
          maxTokens: 2000,
          supportsStructuredOutput: false,
        }
      }
    }

    return null
  }
}
