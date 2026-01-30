/**
 * Health Monitor
 * Monitors model health and availability
 */

export interface ModelHealth {
  model: string
  provider: string
  status: 'healthy' | 'degraded' | 'down'
  lastCheck: Date
  latency: number // milliseconds
  errorRate: number // 0-1
  consecutiveFailures: number
}

export class HealthMonitor {
  private healthStatus: Map<string, ModelHealth> = new Map()
  private checkInterval: NodeJS.Timeout | null = null
  private checkIntervalMs = 30000 // 30 seconds

  constructor() {
    this.startMonitoring()
  }

  /**
   * Start health monitoring
   */
  private startMonitoring(): void {
    this.checkInterval = setInterval(() => {
      this.checkHealth()
    }, this.checkIntervalMs)
  }

  /**
   * Check health of all models
   */
  private async checkHealth(): Promise<void> {
    const models = [
      { model: 'gpt-4o', provider: 'openai' },
      { model: 'gpt-4o-mini', provider: 'openai' },
      { model: 'gemini-2.0-flash-exp', provider: 'google' },
      { model: 'gemini-1.5-pro', provider: 'google' },
    ]

    for (const { model, provider } of models) {
      await this.checkModelHealth(model, provider)
    }
  }

  /**
   * Check health of specific model
   */
  private async checkModelHealth(model: string, provider: string): Promise<void> {
    const startTime = Date.now()

    try {
      // Simple health check: try to make a minimal API call
      if (provider === 'openai' && process.env.OPENAI_API_KEY) {
        // Check OpenAI (simplified - would need actual API call)
        const latency = Date.now() - startTime
        this.updateHealth(model, provider, 'healthy', latency, 0)
      } else if (provider === 'google' && process.env.GEMINI_API_KEY) {
        // Check Google (simplified - would need actual API call)
        const latency = Date.now() - startTime
        this.updateHealth(model, provider, 'healthy', latency, 0)
      } else {
        // No API key - mark as down
        this.updateHealth(model, provider, 'down', 0, 1)
      }
    } catch (error: any) {
      const latency = Date.now() - startTime
      const current = this.healthStatus.get(model)
      const failures = (current?.consecutiveFailures || 0) + 1

      this.updateHealth(
        model,
        provider,
        failures >= 5 ? 'down' : 'degraded',
        latency,
        failures >= 5 ? 1 : 0.5,
        failures
      )
    }
  }

  /**
   * Update health status
   */
  private updateHealth(
    model: string,
    provider: string,
    status: 'healthy' | 'degraded' | 'down',
    latency: number,
    errorRate: number,
    consecutiveFailures: number = 0
  ): void {
    const current = this.healthStatus.get(model)
    this.healthStatus.set(model, {
      model,
      provider,
      status,
      lastCheck: new Date(),
      latency,
      errorRate: current ? (current.errorRate * 0.7 + errorRate * 0.3) : errorRate, // Exponential moving average
      consecutiveFailures: consecutiveFailures || current?.consecutiveFailures || 0,
    })
  }

  /**
   * Record model call result
   */
  recordCall(model: string, success: boolean, latency: number): void {
    const current = this.healthStatus.get(model)
    if (!current) {
      return
    }

    const errorRate = success ? 0 : 1
    const newErrorRate = current.errorRate * 0.9 + errorRate * 0.1 // EMA
    const consecutiveFailures = success ? 0 : (current.consecutiveFailures || 0) + 1

    this.healthStatus.set(model, {
      ...current,
      status:
        consecutiveFailures >= 5
          ? 'down'
          : newErrorRate > 0.5
          ? 'degraded'
          : 'healthy',
      latency: current.latency * 0.9 + latency * 0.1, // EMA
      errorRate: newErrorRate,
      consecutiveFailures,
      lastCheck: new Date(),
    })
  }

  /**
   * Get model health
   */
  getHealth(model: string): ModelHealth | null {
    return this.healthStatus.get(model) || null
  }

  /**
   * Check if model is available
   */
  isAvailable(model: string): boolean {
    const health = this.healthStatus.get(model)
    return health?.status === 'healthy' || health?.status === 'degraded'
  }

  /**
   * Get best available model (lowest latency, healthy)
   */
  getBestModel(providers: string[] = ['openai', 'google']): string | null {
    const available = Array.from(this.healthStatus.values())
      .filter((h) => h.status === 'healthy' && providers.includes(h.provider))
      .sort((a, b) => a.latency - b.latency)

    return available.length > 0 ? available[0].model : null
  }

  /**
   * Stop monitoring
   */
  stop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval)
      this.checkInterval = null
    }
  }
}
