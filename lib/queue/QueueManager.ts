/**
 * Queue Manager
 * Manages async job queues with BullMQ
 */

import { Queue, Worker, QueueOptions, WorkerOptions } from 'bullmq'
import { getRedisClient } from '../cache/RedisClient'

export type QueueType = 'embeddings' | 'pdf' | 'image' | 'indexing' | 'web-fetch'

/** BullMQ/Redis: queue names must not contain ':' - use hyphen prefix. */
function getQueueName(queueType: QueueType): string {
  return `kre-${queueType}`
}

interface QueueConfig {
  priority: number
  concurrency: number
  attempts: number
  backoff: {
    type: 'exponential'
    delay: number
  }
}

const QUEUE_CONFIGS: Record<QueueType, QueueConfig> = {
  embeddings: {
    priority: 10, // High priority
    concurrency: 5,
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
  },
  pdf: {
    priority: 5, // Medium priority
    concurrency: 3,
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 3000,
    },
  },
  image: {
    priority: 5, // Medium priority
    concurrency: 3,
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 3000,
    },
  },
  indexing: {
    priority: 1, // Low priority
    concurrency: 2,
    attempts: 2,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
  },
  'web-fetch': {
    priority: 1, // Low priority
    concurrency: 5,
    attempts: 2,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
  },
}

export class QueueManager {
  private queues: Map<QueueType, Queue> = new Map()
  private workers: Map<QueueType, Worker> = new Map()
  private registeredWorkers: Set<QueueType> = new Set()
  private redisClient: ReturnType<typeof getRedisClient>

  constructor() {
    this.redisClient = getRedisClient()
    this.initializeQueues()
  }

  /**
   * Initialize queues
   */
  private initializeQueues(): void {
    // Only initialize if Redis is available
    if (!this.redisClient.isAvailable()) {
      console.warn('[QueueManager] Redis not available, queues will use in-memory fallback')
      return
    }

    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379'
    const connection = {
      host: redisUrl.includes('://') ? new URL(redisUrl).hostname : 'localhost',
      port: redisUrl.includes('://') ? parseInt(new URL(redisUrl).port) || 6379 : 6379,
    }

    // Initialize queues for each type
    for (const queueType of Object.keys(QUEUE_CONFIGS) as QueueType[]) {
      const config = QUEUE_CONFIGS[queueType]

      const queue = new Queue(getQueueName(queueType), {
        connection,
        defaultJobOptions: {
          attempts: config.attempts,
          backoff: {
            type: config.backoff.type,
            delay: config.backoff.delay,
          },
          removeOnComplete: {
            age: 3600, // Keep completed jobs for 1 hour
            count: 1000, // Keep last 1000 jobs
          },
          removeOnFail: {
            age: 86400, // Keep failed jobs for 24 hours
          },
        },
      })

      this.queues.set(queueType, queue)
    }
  }

  /**
   * Add job to queue
   */
  async enqueue<T>(
    queueType: QueueType,
    jobData: T,
    options?: {
      priority?: number
      delay?: number
      jobId?: string
    }
  ): Promise<string> {
    const queue = this.queues.get(queueType)

    if (!queue) {
      // Fallback to in-memory processing if queue not available
      console.warn(`[QueueManager] Queue ${queueType} not available, processing synchronously`)
      return 'fallback'
    }

    const config = QUEUE_CONFIGS[queueType]
    const job = await queue.add(
      'process',
      jobData,
      {
        priority: options?.priority ?? config.priority,
        delay: options?.delay,
        jobId: options?.jobId,
      }
    )

    return job.id!
  }

  /**
   * Register worker for queue
   */
  registerWorker<T, R>(
    queueType: QueueType,
    processor: (job: { data: T }) => Promise<R>
  ): void {
    if (!this.redisClient.isAvailable()) {
      return
    }

    const queue = this.queues.get(queueType)
    if (!queue) {
      return
    }

    const config = QUEUE_CONFIGS[queueType]
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379'
    const connection = {
      host: redisUrl.includes('://') ? new URL(redisUrl).hostname : 'localhost',
      port: redisUrl.includes('://') ? parseInt(new URL(redisUrl).port) || 6379 : 6379,
    }

    const worker = new Worker(
      getQueueName(queueType),
      async (job) => {
        try {
          const result = await processor({ data: job.data as T })
          return result
        } catch (error: any) {
          console.error(`[QueueManager] Worker error for ${queueType}:`, error)
          throw error
        }
      },
      {
        connection,
        concurrency: config.concurrency,
      }
    )

    worker.on('completed', (job) => {
      console.log(`[QueueManager] Job ${job.id} completed in ${queueType} queue`)
    })

    worker.on('failed', (job, err) => {
      console.error(`[QueueManager] Job ${job?.id} failed in ${queueType} queue:`, err.message)
    })

    worker.on('active', (job) => {
      console.log(`[QueueManager] Job ${job.id} started in ${queueType} queue`)
    })

    worker.on('completed', (job) => {
      console.log(`[QueueManager] Job ${job.id} completed in ${queueType} queue`)
    })

    this.workers.set(queueType, worker)
    this.registeredWorkers.add(queueType)
    console.log(`[QueueManager] Worker registered for ${queueType}`)
  }

  /**
   * Get registered workers
   */
  getRegisteredWorkers(): QueueType[] {
    return Array.from(this.registeredWorkers)
  }

  /**
   * Check workers health
   */
  async checkWorkersHealth(): Promise<{ [key in QueueType]: boolean }> {
    const health: any = {}
    for (const queueType of Object.keys(QUEUE_CONFIGS) as QueueType[]) {
      health[queueType] = this.registeredWorkers.has(queueType)
    }
    return health
  }

  /**
   * Get queue status
   */
  async getQueueStatus(queueType: QueueType): Promise<{
    waiting: number
    active: number
    completed: number
    failed: number
  }> {
    const queue = this.queues.get(queueType)
    if (!queue) {
      return {
        waiting: 0,
        active: 0,
        completed: 0,
        failed: 0,
      }
    }

    const [waiting, active, completed, failed] = await Promise.all([
      queue.getWaitingCount(),
      queue.getActiveCount(),
      queue.getCompletedCount(),
      queue.getFailedCount(),
    ])

    return {
      waiting,
      active,
      completed,
      failed,
    }
  }

  /**
   * Get job by ID
   */
  async getJob(queueType: QueueType, jobId: string): Promise<any> {
    const queue = this.queues.get(queueType)
    if (!queue) {
      return null
    }

    return await queue.getJob(jobId)
  }

  /**
   * Close all queues and workers
   */
  async close(): Promise<void> {
    for (const worker of this.workers.values()) {
      await worker.close()
    }

    for (const queue of this.queues.values()) {
      await queue.close()
    }

    this.queues.clear()
    this.workers.clear()
  }
}

// Singleton instance
let queueManagerInstance: QueueManager | null = null

export function getQueueManager(): QueueManager {
  if (!queueManagerInstance) {
    queueManagerInstance = new QueueManager()
  }
  return queueManagerInstance
}
