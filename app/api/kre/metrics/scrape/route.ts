/**
 * GET /api/kre/metrics/scrape
 * Prometheus scrape endpoint: same Prometheus text format as GET /api/kre/metrics,
 * but no auth when ENABLE_PROMETHEUS_SCRAPE=1 (for internal Prometheus scrapers).
 * Sprint 2 – monitoring stack.
 */

import { NextRequest } from 'next/server'
import { getKrePrometheusMetrics } from '@/lib/kre/metrics/KreMetrics'

const PROMETHEUS_CONTENT_TYPE = 'text/plain; charset=utf-8; version=0.0.4'

export async function GET(req: NextRequest) {
  const allowScrape = process.env.ENABLE_PROMETHEUS_SCRAPE === 'true'
  if (!allowScrape) {
    return new Response('Scrape not enabled', { status: 404 })
  }

  try {
    const body = await getKrePrometheusMetrics()
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': PROMETHEUS_CONTENT_TYPE,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error: any) {
    console.error('[KRE-Metrics-Scrape] Error:', error)
    return new Response('Failed to get metrics', { status: 500 })
  }
}
