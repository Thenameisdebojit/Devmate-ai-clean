/**
 * Hallucination Tracker
 * Tracks hallucination metrics over time
 */

import { HallucinationMetrics } from './HallucinationMeasurer'
import { getRedisCache } from '../../cache/RedisCache'

export interface TrackedMetrics {
  query: string
  metrics: HallucinationMetrics
  timestamp: number
  domain: string
  nliVerificationScore?: number // NLI-based fact verification score
  focusMode?: string
}

export class HallucinationTracker {
  private redisCache = getRedisCache()
  private readonly METRICS_KEY_PREFIX = 'kre:analytics:hallucination:'
  private readonly DAILY_STATS_KEY = 'kre:analytics:hallucination:daily'

  /**
   * Track hallucination metrics for a query
   */
  async track(metrics: HallucinationMetrics, query: string, domain: string = 'general'): Promise<void> {
    const tracked: TrackedMetrics = {
      query,
      metrics,
      timestamp: Date.now(),
      domain,
    }

    // Store individual metric
    const key = `${this.METRICS_KEY_PREFIX}${Date.now()}-${Math.random().toString(36).substring(7)}`
    await this.redisCache.set('analytics', key, tracked, 86400 * 7) // 7 days

    // Update daily stats
    await this.updateDailyStats(metrics, domain)
  }

  /**
   * Update daily statistics
   */
  private async updateDailyStats(metrics: HallucinationMetrics, domain: string): Promise<void> {
    const today = new Date().toISOString().split('T')[0]
    const statsKey = `${this.DAILY_STATS_KEY}:${today}:${domain}`

    const existing = await this.redisCache.get<any>('analytics', statsKey) || {
      count: 0,
      totalHallucinationRate: 0,
      totalCitationCoverage: 0,
      highHallucinationCount: 0,
      lowCoverageCount: 0,
    }

    existing.count++
    existing.totalHallucinationRate += metrics.hallucinationRate
    existing.totalCitationCoverage += metrics.citationCoverage
    if (metrics.hallucinationRate > 0.2) {
      existing.highHallucinationCount++
    }
    if (metrics.citationCoverage < 0.8) {
      existing.lowCoverageCount++
    }

    await this.redisCache.set('analytics', statsKey, existing, 86400 * 30) // 30 days
  }

  /**
   * Get daily statistics
   */
  async getDailyStats(date: string, domain: string = 'general'): Promise<{
    count: number
    averageHallucinationRate: number
    averageCitationCoverage: number
    highHallucinationCount: number
    lowCoverageCount: number
  } | null> {
    const statsKey = `${this.DAILY_STATS_KEY}:${date}:${domain}`
    const stats = await this.redisCache.get<any>('analytics', statsKey)

    if (!stats) {
      return null
    }

    return {
      count: stats.count,
      averageHallucinationRate: stats.totalHallucinationRate / stats.count,
      averageCitationCoverage: stats.totalCitationCoverage / stats.count,
      highHallucinationCount: stats.highHallucinationCount,
      lowCoverageCount: stats.lowCoverageCount,
    }
  }

  /**
   * Check if hallucination rate exceeds threshold
   */
  async checkThreshold(domain: string = 'general'): Promise<{
    exceeded: boolean
    currentRate: number
    threshold: number
  }> {
    const today = new Date().toISOString().split('T')[0]
    const stats = await this.getDailyStats(today, domain)

    if (!stats) {
      return {
        exceeded: false,
        currentRate: 0,
        threshold: 0.2,
      }
    }

    const threshold = parseFloat(process.env.KRE_HALLUCINATION_THRESHOLD || '0.2')
    return {
      exceeded: stats.averageHallucinationRate > threshold,
      currentRate: stats.averageHallucinationRate,
      threshold,
    }
  }
}
