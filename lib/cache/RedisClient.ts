/**
 * Redis Client Wrapper
 * Provides connection pooling, error handling, and fallback
 */

import Redis from 'ioredis'

export class RedisClient {
  private client: Redis | null = null
  private isConnected = false
  private connectionAttempts = 0
  private maxConnectionAttempts = 3

  constructor() {
    this.initialize()
  }

  /**
   * Initialize Redis client
   */
  private initialize(): void {
    try {
      const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379'
      
      this.client = new Redis(redisUrl, {
        maxRetriesPerRequest: 3,
        retryStrategy: (times) => {
          if (times > this.maxConnectionAttempts) {
            console.error('[RedisClient] Max connection attempts reached')
            return null // Stop retrying
          }
          const delay = Math.min(times * 50, 2000)
          return delay
        },
        reconnectOnError: (err) => {
          const targetError = 'READONLY'
          if (err.message.includes(targetError)) {
            return true // Reconnect on READONLY error
          }
          return false
        },
        enableReadyCheck: true,
        lazyConnect: true,
      })

      this.client.on('connect', () => {
        console.log('[RedisClient] Connecting to Redis...')
      })

      this.client.on('ready', () => {
        this.isConnected = true
        this.connectionAttempts = 0
        console.log('[RedisClient] Redis client ready')
      })

      this.client.on('error', (err) => {
        console.error('[RedisClient] Redis error:', err.message)
        this.isConnected = false
      })

      this.client.on('close', () => {
        this.isConnected = false
        console.log('[RedisClient] Redis connection closed')
      })

      // Attempt connection
      this.client.connect().catch((err) => {
        console.warn('[RedisClient] Failed to connect to Redis:', err.message)
        console.warn('[RedisClient] Falling back to in-memory cache')
      })

      // Verify connection with ping after a delay
      setTimeout(async () => {
        const pingResult = await this.ping()
        if (!pingResult && process.env.NODE_ENV === 'production') {
          console.error('[RedisClient] CRITICAL: Redis ping failed in production')
          // In production, this should be monitored
        } else if (!pingResult) {
          console.warn('[RedisClient] Redis not available, using in-memory fallback')
        } else {
          console.log('[RedisClient] Redis connection verified')
        }
      }, 2000) // Wait 2s for connection
    } catch (error: any) {
      console.warn('[RedisClient] Redis not available:', error.message)
      console.warn('[RedisClient] Falling back to in-memory cache')
    }
  }

  /**
   * Ping Redis to verify connection
   */
  async ping(): Promise<boolean> {
    if (!this.isAvailable()) return false
    try {
      const result = await this.client!.ping()
      return result === 'PONG'
    } catch {
      return false
    }
  }

  /**
   * Get Redis client (if available)
   */
  getClient(): Redis | null {
    return this.isConnected ? this.client : null
  }

  /**
   * Check if Redis is available
   */
  isAvailable(): boolean {
    return this.isConnected && this.client !== null
  }

  /**
   * Get value from Redis
   */
  async get(key: string): Promise<string | null> {
    if (!this.isAvailable()) {
      return null
    }

    try {
      return await this.client!.get(key)
    } catch (error: any) {
      console.error('[RedisClient] Get error:', error.message)
      return null
    }
  }

  /**
   * Set value in Redis
   */
  async set(key: string, value: string, ttlSeconds?: number): Promise<boolean> {
    if (!this.isAvailable()) {
      return false
    }

    try {
      if (ttlSeconds) {
        await this.client!.setex(key, ttlSeconds, value)
      } else {
        await this.client!.set(key, value)
      }
      return true
    } catch (error: any) {
      console.error('[RedisClient] Set error:', error.message)
      return false
    }
  }

  /**
   * Delete key from Redis
   */
  async delete(key: string): Promise<boolean> {
    if (!this.isAvailable()) {
      return false
    }

    try {
      await this.client!.del(key)
      return true
    } catch (error: any) {
      console.error('[RedisClient] Delete error:', error.message)
      return false
    }
  }

  /**
   * Delete multiple keys
   */
  async deleteMany(keys: string[]): Promise<number> {
    if (!this.isAvailable() || keys.length === 0) {
      return 0
    }

    try {
      return await this.client!.del(...keys)
    } catch (error: any) {
      console.error('[RedisClient] DeleteMany error:', error.message)
      return 0
    }
  }

  /**
   * Check if key exists
   */
  async exists(key: string): Promise<boolean> {
    if (!this.isAvailable()) {
      return false
    }

    try {
      const result = await this.client!.exists(key)
      return result === 1
    } catch (error: any) {
      console.error('[RedisClient] Exists error:', error.message)
      return false
    }
  }

  /**
   * Set expiration on key
   */
  async expire(key: string, seconds: number): Promise<boolean> {
    if (!this.isAvailable()) {
      return false
    }

    try {
      const result = await this.client!.expire(key, seconds)
      return result === 1
    } catch (error: any) {
      console.error('[RedisClient] Expire error:', error.message)
      return false
    }
  }

  /**
   * Close connection
   */
  async close(): Promise<void> {
    if (this.client) {
      await this.client.quit()
      this.isConnected = false
    }
  }
}

// Singleton instance
let redisClientInstance: RedisClient | null = null

export function getRedisClient(): RedisClient {
  if (!redisClientInstance) {
    redisClientInstance = new RedisClient()
  }
  return redisClientInstance
}
