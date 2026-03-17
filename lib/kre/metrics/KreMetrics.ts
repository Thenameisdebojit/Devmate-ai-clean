/**
 * KRE Metrics (Prometheus-style)
 *
 * Provides a small set of metrics for the General-domain KRE:
 * - Search latency and errors
 * - Cache hits/misses (including semantic cache when added)
 * - LLM inference latency
 *
 * These metrics are exposed via a dedicated KRE metrics endpoint and are
 * safe for use alongside other domains because all labels are KRE-specific.
 */

import client from 'prom-client'

const register = new client.Registry()

// Use application-wide default labels so dashboards can group by component.
register.setDefaultLabels({
  component: 'kre',
  domain: 'general',
})

client.collectDefaultMetrics({ register })

const searchLatency = new client.Histogram({
  name: 'kre_search_latency_seconds',
  help: 'Latency of KRE General-domain search requests in seconds',
  labelNames: ['endpoint', 'status'],
  registers: [register],
})

const searchErrors = new client.Counter({
  name: 'kre_search_errors_total',
  help: 'Total number of KRE General-domain search errors',
  labelNames: ['endpoint', 'error_type'],
  registers: [register],
})

const cacheHits = new client.Counter({
  name: 'kre_cache_hits_total',
  help: 'Total number of KRE cache hits by cache layer',
  labelNames: ['layer'],
  registers: [register],
})

const cacheMisses = new client.Counter({
  name: 'kre_cache_misses_total',
  help: 'Total number of KRE cache misses by cache layer',
  labelNames: ['layer'],
  registers: [register],
})

const llmLatency = new client.Histogram({
  name: 'kre_llm_latency_seconds',
  help: 'Latency of KRE LLM inference calls in seconds',
  labelNames: ['provider', 'model'],
  registers: [register],
})

export const kreMetrics = {
  register,
  searchLatency,
  searchErrors,
  cacheHits,
  cacheMisses,
  llmLatency,

  recordSearchLatency(endpoint: string, status: 'success' | 'error', durationMs: number) {
    searchLatency.observe({ endpoint, status }, durationMs / 1000)
  },

  recordSearchError(endpoint: string, errorType: string) {
    searchErrors.inc({ endpoint, error_type: errorType })
  },

  recordCacheHit(layer: string) {
    cacheHits.inc({ layer })
  },

  recordCacheMiss(layer: string) {
    cacheMisses.inc({ layer })
  },

  recordLlmLatency(provider: string, model: string, durationMs: number) {
    llmLatency.observe({ provider, model }, durationMs / 1000)
  },
}

export async function getKrePrometheusMetrics(): Promise<string> {
  return register.metrics()
}

