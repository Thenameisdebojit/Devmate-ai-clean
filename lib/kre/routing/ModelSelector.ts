/**
 * Model Selector
 * Selects appropriate model based on query complexity and user tier
 */

import { NormalizedQuery } from '../types'
import { CostCalculator } from './CostCalculator'

export type UserTier = 'free' | 'pro' | 'enterprise'

export interface ModelSelection {
  model: string
  provider: 'openai' | 'google'
  reason: string
  estimatedCost: number
}

export class ModelSelector {
  private costCalculator: CostCalculator

  constructor() {
    this.costCalculator = new CostCalculator()
  }

  /**
   * Select model based on query complexity and user tier
   */
  selectModel(
    normalizedQuery: NormalizedQuery,
    userTier: UserTier = 'free',
    estimatedTokens: number = 1000
  ): ModelSelection {
    const complexity = this.analyzeComplexity(normalizedQuery, estimatedTokens)

    // Free tier: Always use cheapest
    if (userTier === 'free') {
      return {
        model: 'gemini-2.0-flash-exp',
        provider: 'google',
        reason: 'Free tier - using cheapest model',
        estimatedCost: this.costCalculator.estimateCost('gemini-2.0-flash-exp', estimatedTokens)
          .estimatedCost,
      }
    }

    // Pro tier: Use cheap for simple, medium for complex
    if (userTier === 'pro') {
      if (complexity === 'simple') {
        return {
          model: 'gemini-2.0-flash-exp',
          provider: 'google',
          reason: 'Simple query - using efficient model',
          estimatedCost: this.costCalculator.estimateCost('gemini-2.0-flash-exp', estimatedTokens)
            .estimatedCost,
        }
      } else if (complexity === 'complex') {
        return {
          model: 'gpt-4o',
          provider: 'openai',
          reason: 'Complex query - using high-quality model',
          estimatedCost: this.costCalculator.estimateCost('gpt-4o', estimatedTokens).estimatedCost,
        }
      } else {
        return {
          model: 'gpt-4o-mini',
          provider: 'openai',
          reason: 'Medium complexity - using balanced model',
          estimatedCost: this.costCalculator.estimateCost('gpt-4o-mini', estimatedTokens)
            .estimatedCost,
        }
      }
    }

    // Enterprise tier: Use best model
    if (userTier === 'enterprise') {
      return {
        model: 'gpt-4o',
        provider: 'openai',
        reason: 'Enterprise tier - using best model',
        estimatedCost: this.costCalculator.estimateCost('gpt-4o', estimatedTokens).estimatedCost,
      }
    }

    // Default fallback
    return {
      model: 'gemini-2.0-flash-exp',
      provider: 'google',
      reason: 'Default selection',
      estimatedCost: this.costCalculator.estimateCost('gemini-2.0-flash-exp', estimatedTokens)
        .estimatedCost,
    }
  }

  /**
   * Analyze query complexity
   */
  private analyzeComplexity(
    normalizedQuery: NormalizedQuery,
    estimatedTokens: number
  ): 'simple' | 'medium' | 'complex' {
    // Simple: Basic factual queries
    if (
      normalizedQuery.intent === 'factual' &&
      normalizedQuery.depth === 'basic' &&
      estimatedTokens < 500
    ) {
      return 'simple'
    }

    // Complex: Code, advanced explanations, large context
    if (
      normalizedQuery.intent === 'code' ||
      normalizedQuery.depth === 'advanced' ||
      estimatedTokens > 2000
    ) {
      return 'complex'
    }

    return 'medium'
  }

  /**
   * Get fallback model (cheaper alternative)
   */
  getFallbackModel(currentModel: string): ModelSelection {
    // If using expensive model, fallback to cheaper
    if (currentModel.includes('gpt-4o') && !currentModel.includes('mini')) {
      return {
        model: 'gpt-4o-mini',
        provider: 'openai',
        reason: 'Fallback to cheaper model',
        estimatedCost: 0, // Will be calculated when used
      }
    }

    if (currentModel.includes('gpt')) {
      return {
        model: 'gemini-2.0-flash-exp',
        provider: 'google',
        reason: 'Fallback to free model',
        estimatedCost: 0,
      }
    }

    // Default fallback
    return {
      model: 'gemini-2.0-flash-exp',
      provider: 'google',
      reason: 'Default fallback',
      estimatedCost: 0,
    }
  }
}
