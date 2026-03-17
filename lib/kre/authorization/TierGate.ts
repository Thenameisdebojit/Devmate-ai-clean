/**
 * Tier Gate
 * Feature gating based on user subscription tier
 * General domain only
 */

import { KreRateLimitTier } from '../rateLimit/RateLimiter'

export type FeatureName = 
  | 'multi-hop-queries'
  | 'advanced-focus-modes'
  | 'custom-models'
  | 'priority-processing'
  | 'extended-conversation-history'
  | 'advanced-analytics'

export interface TierFeatureConfig {
  allowed: boolean
  reason?: string
}

/**
 * Feature availability by tier
 */
const FEATURE_TIERS: Record<FeatureName, KreRateLimitTier[]> = {
  'multi-hop-queries': ['pro', 'enterprise'],
  'advanced-focus-modes': ['pro', 'enterprise'],
  'custom-models': ['enterprise'],
  'priority-processing': ['enterprise'],
  'extended-conversation-history': ['pro', 'enterprise'],
  'advanced-analytics': ['pro', 'enterprise'],
}

/**
 * Get user tier from user object
 * Defaults to 'free' if tier cannot be determined
 */
export function getUserTier(user: any): KreRateLimitTier {
  // Check if user has explicit tier/subscription field
  if (user.tier) {
    const tier = user.tier.toLowerCase()
    if (['free', 'pro', 'enterprise'].includes(tier)) {
      return tier as KreRateLimitTier
    }
  }

  // Check role-based tier mapping
  if (user.role === 'admin' || user.role === 'super_user') {
    return 'enterprise'
  }

  // Default to free tier
  return 'free'
}

/**
 * Check if a feature is available for a user tier
 */
export function isFeatureAllowed(
  feature: FeatureName,
  tier: KreRateLimitTier
): TierFeatureConfig {
  const allowedTiers = FEATURE_TIERS[feature]
  const allowed = allowedTiers.includes(tier)

  if (!allowed) {
    return {
      allowed: false,
      reason: `Feature '${feature}' requires ${allowedTiers.join(' or ')} tier. Current tier: ${tier}`,
    }
  }

  return {
    allowed: true,
  }
}

/**
 * Gate a feature - throws error if not allowed
 */
export function gateFeature(
  feature: FeatureName,
  tier: KreRateLimitTier
): void {
  const config = isFeatureAllowed(feature, tier)
  if (!config.allowed) {
    throw new Error(config.reason || `Feature '${feature}' not available for tier '${tier}'`)
  }
}

/**
 * TierGate class for convenient feature checking
 */
export class TierGate {
  private tier: KreRateLimitTier

  constructor(tier: KreRateLimitTier) {
    this.tier = tier
  }

  /**
   * Check if feature is allowed
   */
  canUse(feature: FeatureName): boolean {
    return isFeatureAllowed(feature, this.tier).allowed
  }

  /**
   * Get feature config
   */
  getFeatureConfig(feature: FeatureName): TierFeatureConfig {
    return isFeatureAllowed(feature, this.tier)
  }

  /**
   * Gate feature (throws if not allowed)
   */
  require(feature: FeatureName): void {
    gateFeature(feature, this.tier)
  }

  /**
   * Get tier
   */
  getTier(): KreRateLimitTier {
    return this.tier
  }
}
