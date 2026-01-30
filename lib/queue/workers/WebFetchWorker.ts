/**
 * Web Fetch Worker
 * Processes web fetching jobs in background
 */

import { getQueueManager } from '../QueueManager'

interface WebFetchJob {
  url: string
  userId: string
  cacheKey?: string
}

export class WebFetchWorker {
  private queueManager = getQueueManager()

  constructor() {
    this.registerWorker()
  }

  /**
   * Register worker
   */
  private registerWorker(): void {
    this.queueManager.registerWorker<WebFetchJob, { content: string; metadata: any }>(
      'web-fetch',
      async ({ data }) => {
        const { url } = data

        console.log(`[WebFetchWorker] Fetching ${url}`)

        try {
          const response = await fetch(url, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; Devmate/1.0)',
            },
            signal: AbortSignal.timeout(10000), // 10 second timeout
          })

          if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`)
          }

          const content = await response.text()
          const metadata = {
            contentType: response.headers.get('content-type'),
            contentLength: content.length,
            fetchedAt: new Date().toISOString(),
          }

          console.log(`[WebFetchWorker] Fetched ${url} (${content.length} bytes)`)

          return {
            content,
            metadata,
          }
        } catch (error: any) {
          console.error(`[WebFetchWorker] Error fetching ${url}:`, error.message)
          throw error
        }
      }
    )
  }

  /**
   * Enqueue web fetch job
   */
  async enqueue(job: WebFetchJob): Promise<string> {
    return await this.queueManager.enqueue('web-fetch', job, {
      priority: 1, // Low priority
    })
  }
}
