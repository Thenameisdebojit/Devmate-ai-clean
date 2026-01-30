/**
 * Cost Calculator
 * Calculates costs for different models and operations
 */

export interface CostEstimate {
  model: string
  provider: string
  inputTokens: number
  outputTokens: number
  estimatedCost: number
  currency: string
}

// Cost per 1K tokens (as of 2024, approximate)
const MODEL_COSTS: Record<string, { input: number; output: number }> = {
  // OpenAI
  'gpt-4o': { input: 0.0025, output: 0.01 },
  'gpt-4o-mini': { input: 0.00015, output: 0.0006 },
  'gpt-4-turbo': { input: 0.01, output: 0.03 },
  // Google
  'gemini-2.0-flash-exp': { input: 0.0, output: 0.0 }, // Free tier
  'gemini-1.5-pro': { input: 0.00125, output: 0.005 },
  'gemini-1.5-flash': { input: 0.0, output: 0.0 }, // Free tier
  // Embeddings
  'text-embedding-3-small': { input: 0.00002, output: 0 },
  'text-embedding-3-large': { input: 0.00013, output: 0 },
  'text-embedding-004': { input: 0.0, output: 0 }, // Free tier
}

export class CostCalculator {
  /**
   * Estimate cost for model call
   */
  estimateCost(
    model: string,
    inputTokens: number,
    outputTokens: number = 0
  ): CostEstimate {
    const costs = MODEL_COSTS[model] || { input: 0.001, output: 0.002 }
    const provider = model.includes('gpt') ? 'openai' : model.includes('gemini') ? 'google' : 'unknown'

    const inputCost = (inputTokens / 1000) * costs.input
    const outputCost = (outputTokens / 1000) * costs.output
    const totalCost = inputCost + outputCost

    return {
      model,
      provider,
      inputTokens,
      outputTokens,
      estimatedCost: totalCost,
      currency: 'USD',
    }
  }

  /**
   * Estimate embedding cost
   */
  estimateEmbeddingCost(model: string, texts: string[]): number {
    // Rough estimate: 1 token per 4 characters
    const totalTokens = texts.reduce((sum, text) => sum + Math.ceil(text.length / 4), 0)
    const costs = MODEL_COSTS[model] || { input: 0.00002, output: 0 }

    return (totalTokens / 1000) * costs.input
  }

  /**
   * Compare costs for different models
   */
  compareCosts(
    models: string[],
    inputTokens: number,
    outputTokens: number = 0
  ): Array<CostEstimate & { savings?: number }> {
    const estimates = models.map((model) =>
      this.estimateCost(model, inputTokens, outputTokens)
    )

    // Find cheapest
    const cheapest = estimates.reduce((min, est) =>
      est.estimatedCost < min.estimatedCost ? est : min
    )

    // Add savings percentage
    return estimates.map((est) => ({
      ...est,
      savings:
        est.estimatedCost > 0
          ? ((est.estimatedCost - cheapest.estimatedCost) / est.estimatedCost) * 100
          : 0,
    }))
  }
}
