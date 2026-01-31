import { NextResponse } from 'next/server'

export async function GET() {
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      { error: 'Service unavailable: OpenAI API key not configured' },
      { status: 503 }
    )
  }
  
  if (!process.env.MONGODB_URI) {
    return NextResponse.json(
      { error: 'Service unavailable: MongoDB URI not configured' },
      { status: 503 }
    )
  }

  // KRE-specific health checks
  try {
    const { getRedisClient } = await import('@/lib/cache/RedisClient')
    const { getQueueManager } = await import('@/lib/queue/QueueManager')
    const { isKREEnabled } = await import('@/lib/kre/config')
    
    const redisClient = getRedisClient()
    const queueManager = getQueueManager()
    
    const redisStatus = redisClient.isAvailable() ? 'connected' : 'down'
    const redisPing = await redisClient.ping().catch(() => false)
    
    const workersHealth = await queueManager.checkWorkersHealth()
    const queuesStatus = Object.values(workersHealth).every(h => h) ? 'active' : 'missing'
    
    return NextResponse.json({
      status: 'ok',
      kre: {
        enabled: isKREEnabled(),
        redis: redisStatus,
        redisPing: redisPing,
        queues: queuesStatus,
        workers: workersHealth,
        fallback: 'enabled',
        generation: 'healthy',
      },
      timestamp: new Date().toISOString()
    })
  } catch (error: any) {
    // If KRE health checks fail, still return basic health
    console.error('[Health] KRE health check failed:', error)
    return NextResponse.json({
      status: 'ok',
      kre: {
        enabled: false,
        error: error.message,
      },
      timestamp: new Date().toISOString()
    })
  }
}
