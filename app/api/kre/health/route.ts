/**
 * KRE Health Check Endpoint
 * Returns health status of KRE system and all dependencies
 */

import { NextRequest, NextResponse } from 'next/server'
import { isKREEnabled, getKREConfig } from '@/lib/kre/config'
import { getElasticsearchClient } from '@/lib/kre/search/ElasticsearchClient'

function hasAnyLLMConfigured(): boolean {
  if (process.env.OPENAI_API_KEY) return true
  if (process.env.GEMINI_API_KEY) return true
  if (process.env.ANTHROPIC_API_KEY) return true
  if (process.env.VLLM_ENABLED === 'true' && process.env.VLLM_URL) return true
  return false
}

export async function GET(req: NextRequest) {
  try {
    const kreEnabled = isKREEnabled()
    const config = getKREConfig()
    const hasModels = hasAnyLLMConfigured()

    // Check service health
    const services: Record<string, boolean> = {
      elasticsearch: false,
      weaviate: false,
      redis: false,
      mongodb: false,
    }

    // Check Elasticsearch
    try {
      const esClient = getElasticsearchClient()
      services.elasticsearch = await esClient.healthCheck()
    } catch (error) {
      services.elasticsearch = false
    }

    // Check Weaviate (if URL is configured)
    if (process.env.WEAVIATE_URL) {
      try {
        const response = await fetch(`${process.env.WEAVIATE_URL}/v1/.well-known/ready`, {
          method: 'GET',
          signal: AbortSignal.timeout(2000),
        })
        services.weaviate = response.ok
      } catch (error) {
        services.weaviate = false
      }
    }

    // Check Redis
    try {
      const { getRedisClient } = await import('@/lib/cache/RedisClient')
      const redisClient = getRedisClient()
      await redisClient.ping()
      services.redis = true
    } catch (error) {
      services.redis = false
    }

    // Check MongoDB
    try {
      const { connectDB } = await import('@/lib/mongodb')
      await connectDB()
      services.mongodb = true
    } catch (error) {
      services.mongodb = false
    }

    // Determine overall status (KRE needs at least one LLM to answer)
    const allHealthy = Object.values(services).every(status => status)
    const status = kreEnabled && allHealthy && hasModels ? 'healthy' : 'degraded'

    return NextResponse.json({
      status,
      kreEnabled,
      hasModels,
      hasWebSearch: config.tavilyEnabled || config.braveEnabled,
      services,
      message: !hasModels ? 'Configure OPENAI_API_KEY, GEMINI_API_KEY, or ANTHROPIC_API_KEY to enable answers.' : undefined,
      timestamp: new Date().toISOString(),
    }, {
      status: status === 'healthy' ? 200 : 200,
    })
  } catch (error: any) {
    console.error('[KRE-Health] Error:', error)
    return NextResponse.json({
      status: 'error',
      kreEnabled: false,
      hasModels: hasAnyLLMConfigured(),
      services: {
        elasticsearch: false,
        weaviate: false,
        redis: false,
        mongodb: false,
      },
      error: error.message,
      timestamp: new Date().toISOString(),
    }, {
      status: 503,
    })
  }
}
