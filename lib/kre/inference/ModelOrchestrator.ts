/**
 * Model Orchestrator
 * Intelligent model selection based on query complexity, load, and cost
 */

import { ModelConfig, GenerationInput } from '../generation/types'
import { NormalizedQuery } from '../types'
import { ModelRouter, ModelRouterOptions } from '../generation/ModelRouter'
import { ModelHealthMonitor, getModelHealthMonitor } from './ModelHealthMonitor'
import { VLLMClient } from './VLLMClient'

export interface QueryComplexity {
  tokenCount: number
  intent: string
  requiresReasoning: boolean
  requiresCode: boolean
}

export class ModelOrchestrator {
  private modelRouter: ModelRouter
  private healthMonitor: ModelHealthMonitor
  private costTracker: Map<string, number> = new Map() // model -> cost per request

  constructor() {
    this.modelRouter = new ModelRouter()
    this.healthMonitor = getModelHealthMonitor()
  }

  /**
   * Analyze query complexity
   */
  analyzeComplexity(
    query: string,
    normalizedQuery: NormalizedQuery
  ): QueryComplexity {
    // Simple token estimation (rough approximation)
    const tokenCount = query.split(/\s+/).length * 1.3 // Rough token estimate

    return {
      tokenCount: Math.round(tokenCount),
      intent: normalizedQuery.intent,
      requiresReasoning: normalizedQuery.intent === 'explanation' || normalizedQuery.intent === 'factual',
      requiresCode: normalizedQuery.intent === 'code',
    }
  }

  /**
   * Select optimal model based on query complexity and availability.
   * When options.thinkingEnabled is true, prefers reasoning-capable models.
   */
  async selectModel(
    input: GenerationInput,
    normalizedQuery: NormalizedQuery,
    options?: ModelRouterOptions
  ): Promise<ModelConfig> {
    const complexity = this.analyzeComplexity(input.question, normalizedQuery)

    // Check vLLM availability
    const vllmAvailable = VLLMClient.isEnabled() &&
      await this.healthMonitor.isAvailable(
        process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
        'vllm'
      )

    // Routing strategy:
    // 1. Simple queries (< 50 tokens): Use vLLM (cost-effective)
    // 2. Complex queries (> 200 tokens): Use GPT-4o (better reasoning)
    // 3. Code queries: Prefer vLLM if available, else GPT-4o
    // 4. High-load periods: Route to vLLM to reduce API costs

    // When Thinking is on, prefer API reasoning models over vLLM
    if (vllmAvailable && !options?.thinkingEnabled) {
      // Use vLLM for simple queries or code queries
      if (complexity.tokenCount < 50 || complexity.requiresCode) {
        return {
          name: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
          provider: 'vllm' as any, // Add vllm as provider type
          model: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
          temperature: 0.2,
          maxTokens: 2000,
          supportsStructuredOutput: false,
        }
      }
    }

    // For complex queries or when vLLM is unavailable, use API models
    // Fall back to ModelRouter's logic
    try {
      return this.modelRouter.selectModel(input, normalizedQuery, options)
    } catch (error) {
      // If ModelRouter fails, try vLLM as last resort
      if (vllmAvailable) {
        return {
          name: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
          provider: 'vllm' as any,
          model: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
          temperature: 0.2,
          maxTokens: 2000,
          supportsStructuredOutput: false,
        }
      }
      throw error
    }
  }

  /**
   * Track cost for a model
   */
  trackCost(model: string, cost: number): void {
    const current = this.costTracker.get(model) || 0
    this.costTracker.set(model, current + cost)
  }

  /**
   * Get cost statistics
   */
  getCostStats(): Record<string, number> {
    return Object.fromEntries(this.costTracker)
  }

  /**
   * Reset cost tracking
   */
  resetCostTracking(): void {
    this.costTracker.clear()
  }
}
