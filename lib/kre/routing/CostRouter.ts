/**
 * Cost Router
 * Routes queries based on cost, complexity, user tier, and budget
 */

import { NormalizedQuery } from '../types'
import { ModelSelector, UserTier } from './ModelSelector'
import { CostCalculator } from './CostCalculator'

export interface RoutingDecision {
  model: string
  provider: 'openai' | 'google'
  reason: string
  estimatedCost: number
  withinBudget: boolean
}

export interface BudgetLimits {
  daily?: number
  monthly?: number
  perQuery?: number
}

export class CostRouter {
  private modelSelector: ModelSelector
  private costCalculator: CostCalculator
  private budgetTracking: Map<string, { daily: number; monthly: number }> = new Map()

  constructor() {
    this.modelSelector = new ModelSelector()
    this.costCalculator = new CostCalculator()
  }

  /**
   * Route query based on cost and budget
   */
  route(
    normalizedQuery: NormalizedQuery,
    options: {
      userId: string
      userTier?: UserTier
      budgetLimits?: BudgetLimits
      estimatedTokens?: number
    }
  ): RoutingDecision {
    const { userId, userTier = 'free', budgetLimits, estimatedTokens = 1000 } = options

    // Get user budget tracking
    const userBudget = this.getUserBudget(userId)

    // Check budget limits
    if (budgetLimits) {
      if (budgetLimits.daily && userBudget.daily >= budgetLimits.daily) {
        // Over daily budget - use cheapest model
        return {
          model: 'gemini-2.0-flash-exp',
          provider: 'google',
          reason: 'Daily budget exceeded - using cheapest model',
          estimatedCost: this.costCalculator.estimateCost('gemini-2.0-flash-exp', estimatedTokens)
            .estimatedCost,
          withinBudget: false,
        }
      }

      if (budgetLimits.monthly && userBudget.monthly >= budgetLimits.monthly) {
        // Over monthly budget - use cheapest model
        return {
          model: 'gemini-2.0-flash-exp',
          provider: 'google',
          reason: 'Monthly budget exceeded - using cheapest model',
          estimatedCost: this.costCalculator.estimateCost('gemini-2.0-flash-exp', estimatedTokens)
            .estimatedCost,
          withinBudget: false,
        }
      }
    }

    // Select model based on complexity and tier
    const selection = this.modelSelector.selectModel(normalizedQuery, userTier, estimatedTokens)

    // Check per-query budget
    const withinBudget =
      !budgetLimits?.perQuery || selection.estimatedCost <= budgetLimits.perQuery

    // If over per-query budget, downgrade
    if (!withinBudget) {
      const fallback = this.modelSelector.getFallbackModel(selection.model)
      return {
        ...fallback,
        estimatedCost: this.costCalculator.estimateCost(fallback.model, estimatedTokens)
          .estimatedCost,
        withinBudget: false,
        reason: 'Per-query budget exceeded - downgraded model',
      }
    }

    return {
      ...selection,
      withinBudget: true,
    }
  }

  /**
   * Track cost for user
   */
  trackCost(userId: string, cost: number): void {
    const budget = this.getUserBudget(userId)
    budget.daily += cost
    budget.monthly += cost
    this.budgetTracking.set(userId, budget)
  }

  /**
   * Get user budget tracking
   */
  private getUserBudget(userId: string): { daily: number; monthly: number } {
    if (!this.budgetTracking.has(userId)) {
      this.budgetTracking.set(userId, { daily: 0, monthly: 0 })
    }
    return this.budgetTracking.get(userId)!
  }

  /**
   * Reset daily budget (call daily)
   */
  resetDailyBudgets(): void {
    for (const [userId, budget] of this.budgetTracking.entries()) {
      budget.daily = 0
    }
  }

  /**
   * Reset monthly budget (call monthly)
   */
  resetMonthlyBudgets(): void {
    for (const [userId, budget] of this.budgetTracking.entries()) {
      budget.monthly = 0
    }
  }

  /**
   * Get user budget status
   */
  getUserBudgetStatus(userId: string): { daily: number; monthly: number } {
    return this.getUserBudget(userId)
  }
}
