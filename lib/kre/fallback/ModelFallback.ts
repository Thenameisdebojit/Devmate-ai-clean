/**
 * Model Fallback System
 * Implements automatic failover with circuit breaker pattern
 */

import { HealthMonitor, ModelHealth } from './HealthMonitor'
import { ModelConfig } from '../generation/types'
import { VLLMClient } from '../inference/VLLMClient'

export interface FallbackChain {
  primary: ModelConfig
  secondary?: ModelConfig
  tertiary?: ModelConfig
}

export class ModelFallback {
  private healthMonitor: HealthMonitor
  private circuitBreakers: Map<string, { failures: number; openedAt?: Date }> = new Map()
  private circuitBreakerThreshold = 5 // failures before opening
  private circuitBreakerTimeout = 60000 // 60 seconds

  constructor() {
    this.healthMonitor = new HealthMonitor()
  }

  /**
   * Execute with fallback
   */
  async executeWithFallback<T>(
    fallbackChain: FallbackChain,
    executor: (model: ModelConfig) => Promise<T>
  ): Promise<T> {
    const startTime = Date.now()

    // Try primary
    if (this.isCircuitOpen(fallbackChain.primary.model)) {
      console.log(`[ModelFallback] Circuit open for ${fallbackChain.primary.model}, trying fallback`)
    } else if (this.healthMonitor.isAvailable(fallbackChain.primary.model)) {
      try {
        const result = await executor(fallbackChain.primary)
        const latency = Date.now() - startTime
        this.healthMonitor.recordCall(fallbackChain.primary.model, true, latency)
        this.resetCircuit(fallbackChain.primary.model)
        return result
      } catch (error: any) {
        const latency = Date.now() - startTime
        this.healthMonitor.recordCall(fallbackChain.primary.model, false, latency)
        this.recordFailure(fallbackChain.primary.model)
        console.log(`[ModelFallback] Primary model failed: ${error.message}`)
      }
    }

    // Try secondary
    if (fallbackChain.secondary) {
      if (this.isCircuitOpen(fallbackChain.secondary.model)) {
        console.log(`[ModelFallback] Circuit open for ${fallbackChain.secondary.model}`)
      } else if (this.healthMonitor.isAvailable(fallbackChain.secondary.model)) {
        try {
          const result = await executor(fallbackChain.secondary)
          const latency = Date.now() - startTime
          this.healthMonitor.recordCall(fallbackChain.secondary.model, true, latency)
          this.resetCircuit(fallbackChain.secondary.model)
          return result
        } catch (error: any) {
          const latency = Date.now() - startTime
          this.healthMonitor.recordCall(fallbackChain.secondary.model, false, latency)
          this.recordFailure(fallbackChain.secondary.model)
          console.log(`[ModelFallback] Secondary model failed: ${error.message}`)
        }
      }
    }

    // Try tertiary
    if (fallbackChain.tertiary) {
      if (this.isCircuitOpen(fallbackChain.tertiary.model)) {
        console.log(`[ModelFallback] Circuit open for ${fallbackChain.tertiary.model}`)
      } else if (this.healthMonitor.isAvailable(fallbackChain.tertiary.model)) {
        try {
          const result = await executor(fallbackChain.tertiary)
          const latency = Date.now() - startTime
          this.healthMonitor.recordCall(fallbackChain.tertiary.model, true, latency)
          this.resetCircuit(fallbackChain.tertiary.model)
          return result
        } catch (error: any) {
          const latency = Date.now() - startTime
          this.healthMonitor.recordCall(fallbackChain.tertiary.model, false, latency)
          this.recordFailure(fallbackChain.tertiary.model)
          console.log(`[ModelFallback] Tertiary model failed: ${error.message}`)
        }
      }
    }

    // All models failed
    throw new Error('All models failed. Please try again later.')
  }

  /**
   * Check if circuit is open
   */
  private isCircuitOpen(model: string): boolean {
    const breaker = this.circuitBreakers.get(model)
    if (!breaker || !breaker.openedAt) {
      return false
    }

    // Check if timeout has passed
    const timeSinceOpen = Date.now() - breaker.openedAt.getTime()
    if (timeSinceOpen > this.circuitBreakerTimeout) {
      // Move to half-open state (reset failures but keep openedAt)
      breaker.failures = 0
      return false
    }

    return breaker.failures >= this.circuitBreakerThreshold
  }

  /**
   * Record failure
   */
  private recordFailure(model: string): void {
    const breaker = this.circuitBreakers.get(model) || { failures: 0 }
    breaker.failures++

    if (breaker.failures >= this.circuitBreakerThreshold && !breaker.openedAt) {
      breaker.openedAt = new Date()
      console.log(`[ModelFallback] Circuit breaker opened for ${model}`)
    }

    this.circuitBreakers.set(model, breaker)
  }

  /**
   * Reset circuit breaker
   */
  private resetCircuit(model: string): void {
    this.circuitBreakers.delete(model)
  }

  /**
   * Get fallback chain for model
   */
  getFallbackChain(model: string): FallbackChain {
    const hasVLLM = VLLMClient.isEnabled()
    const vllmModel = process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct'

    // Default fallback chains
    if (model.includes('gpt-4o') && !model.includes('mini')) {
      return {
        primary: {
          name: 'gpt-4o',
          provider: 'openai',
          model: 'gpt-4o',
          temperature: 0.2,
          maxTokens: 2000,
          supportsStructuredOutput: true,
        },
        secondary: hasVLLM
          ? {
              name: vllmModel,
              provider: 'vllm' as any,
              model: vllmModel,
              temperature: 0.2,
              maxTokens: 2000,
              supportsStructuredOutput: false,
            }
          : {
              name: 'gpt-4o-mini',
              provider: 'openai',
              model: 'gpt-4o-mini',
              temperature: 0.2,
              maxTokens: 2000,
              supportsStructuredOutput: true,
            },
        tertiary: {
          name: 'gemini-2.0-flash-exp',
          provider: 'google',
          model: 'gemini-2.0-flash-exp',
          temperature: 0.2,
          maxTokens: 2000,
          supportsStructuredOutput: false,
        },
      }
    }

    if (model.includes('gemini')) {
      return {
        primary: {
          name: model,
          provider: 'google',
          model: model,
          temperature: 0.2,
          maxTokens: 2000,
          supportsStructuredOutput: false,
        },
        secondary: hasVLLM
          ? {
              name: vllmModel,
              provider: 'vllm' as any,
              model: vllmModel,
              temperature: 0.2,
              maxTokens: 2000,
              supportsStructuredOutput: false,
            }
          : process.env.OPENAI_API_KEY
          ? {
              name: 'gpt-4o-mini',
              provider: 'openai',
              model: 'gpt-4o-mini',
              temperature: 0.2,
              maxTokens: 2000,
              supportsStructuredOutput: true,
            }
          : undefined,
      }
    }

    // vLLM model fallback chain
    if (model.includes('llama') || model === vllmModel) {
      return {
        primary: {
          name: vllmModel,
          provider: 'vllm' as any,
          model: vllmModel,
          temperature: 0.2,
          maxTokens: 2000,
          supportsStructuredOutput: false,
        },
        secondary: process.env.OPENAI_API_KEY
          ? {
              name: 'gpt-4o-mini',
              provider: 'openai',
              model: 'gpt-4o-mini',
              temperature: 0.2,
              maxTokens: 2000,
              supportsStructuredOutput: true,
            }
          : process.env.GEMINI_API_KEY
          ? {
              name: 'gemini-2.0-flash-exp',
              provider: 'google',
              model: 'gemini-2.0-flash-exp',
              temperature: 0.2,
              maxTokens: 2000,
              supportsStructuredOutput: false,
            }
          : undefined,
      }
    }

    // Default
    return {
      primary: {
        name: model,
        provider: 'openai',
        model: model,
        temperature: 0.2,
        maxTokens: 2000,
        supportsStructuredOutput: true,
      },
    }
  }
}
