/**
 * Model Health Monitor
 * Monitors health of all LLM models (vLLM, OpenAI, Gemini)
 */

import { VLLMClient } from './VLLMClient'

export interface ModelHealth {
  model: string
  provider: 'vllm' | 'openai' | 'google'
  healthy: boolean
  lastCheck: number
  latency?: number // milliseconds
  error?: string
}

export class ModelHealthMonitor {
  private healthCache: Map<string, ModelHealth> = new Map()
  private checkInterval: number = 30000 // 30 seconds
  private vllmClient: VLLMClient

  constructor() {
    this.vllmClient = new VLLMClient()
  }

  /**
   * Check health of a specific model
   */
  async checkHealth(
    model: string,
    provider: 'vllm' | 'openai' | 'google'
  ): Promise<ModelHealth> {
    const cacheKey = `${provider}:${model}`
    const cached = this.healthCache.get(cacheKey)

    // Return cached result if still fresh
    if (cached && Date.now() - cached.lastCheck < this.checkInterval) {
      return cached
    }

    const startTime = Date.now()
    let healthy = false
    let error: string | undefined

    try {
      switch (provider) {
        case 'vllm':
          healthy = await this.vllmClient.healthCheck()
          break
        case 'openai':
          // OpenAI doesn't have a health endpoint, so we assume it's healthy if API key exists
          healthy = !!process.env.OPENAI_API_KEY
          break
        case 'google':
          // Gemini doesn't have a health endpoint, so we assume it's healthy if API key exists
          healthy = !!process.env.GEMINI_API_KEY
          break
      }
    } catch (err: any) {
      healthy = false
      error = err.message
    }

    const latency = Date.now() - startTime
    const health: ModelHealth = {
      model,
      provider,
      healthy,
      lastCheck: Date.now(),
      latency,
      error,
    }

    this.healthCache.set(cacheKey, health)
    return health
  }

  /**
   * Check health of all available models
   */
  async checkAllHealth(): Promise<ModelHealth[]> {
    const checks: Promise<ModelHealth>[] = []

    // Check vLLM if enabled
    if (VLLMClient.isEnabled()) {
      const vllmModel = process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct'
      checks.push(this.checkHealth(vllmModel, 'vllm'))
    }

    // Check OpenAI if API key exists
    if (process.env.OPENAI_API_KEY) {
      checks.push(this.checkHealth('gpt-4o', 'openai'))
    }

    // Check Gemini if API key exists
    if (process.env.GEMINI_API_KEY) {
      checks.push(this.checkHealth('gemini-2.0-flash-exp', 'google'))
    }

    return Promise.all(checks)
  }

  /**
   * Check if a model is available
   */
  async isAvailable(
    model: string,
    provider: 'vllm' | 'openai' | 'google'
  ): Promise<boolean> {
    const health = await this.checkHealth(model, provider)
    return health.healthy
  }

  /**
   * Get health status for a model (cached)
   */
  getHealth(model: string, provider: 'vllm' | 'openai' | 'google'): ModelHealth | null {
    const cacheKey = `${provider}:${model}`
    return this.healthCache.get(cacheKey) || null
  }

  /**
   * Clear health cache
   */
  clearCache(): void {
    this.healthCache.clear()
  }
}

// Singleton instance
let healthMonitorInstance: ModelHealthMonitor | null = null

export function getModelHealthMonitor(): ModelHealthMonitor {
  if (!healthMonitorInstance) {
    healthMonitorInstance = new ModelHealthMonitor()
  }
  return healthMonitorInstance
}
