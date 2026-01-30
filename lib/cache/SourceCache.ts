/**
 * Source Cache
 * Caches web sources, PDF content, and image metadata
 */

import { WebSourceCache, CachedWebSource } from './WebSourceCache'
import { getRedisCache } from './RedisCache'
import { createHash } from 'crypto'

export class SourceCache {
  private webCache: WebSourceCache
  private redisCache = getRedisCache()

  constructor() {
    this.webCache = new WebSourceCache()
  }

  /**
   * Cache web source
   */
  async cacheWebSource(url: string, content: string, metadata?: any): Promise<void> {
    const source: CachedWebSource = {
      url,
      content,
      metadata: {
        ...metadata,
        contentLength: content.length,
        fetchedAt: new Date().toISOString(),
      },
    }

    await this.webCache.set(url, source)
  }

  /**
   * Get cached web source
   */
  async getWebSource(url: string): Promise<CachedWebSource | null> {
    return await this.webCache.get(url)
  }

  /**
   * Cache PDF content
   */
  async cachePDF(pdfUrl: string, content: string, metadata?: any): Promise<void> {
    const key = this.createPDFKey(pdfUrl)
    await this.redisCache.set('source-lookup', key, {
      url: pdfUrl,
      content,
      metadata: {
        ...metadata,
        type: 'pdf',
        cachedAt: new Date().toISOString(),
      },
    })
  }

  /**
   * Get cached PDF
   */
  async getPDF(pdfUrl: string): Promise<{ content: string; metadata: any } | null> {
    const key = this.createPDFKey(pdfUrl)
    return await this.redisCache.get('source-lookup', key)
  }

  /**
   * Cache image metadata
   */
  async cacheImage(imageUrl: string, metadata: {
    width?: number
    height?: number
    type?: string
    caption?: string
  }): Promise<void> {
    const key = this.createImageKey(imageUrl)
    await this.redisCache.set('source-lookup', key, {
      url: imageUrl,
      metadata: {
        ...metadata,
        type: 'image',
        cachedAt: new Date().toISOString(),
      },
    })
  }

  /**
   * Get cached image metadata
   */
  async getImage(imageUrl: string): Promise<{ metadata: any } | null> {
    const key = this.createImageKey(imageUrl)
    return await this.redisCache.get('source-lookup', key)
  }

  /**
   * Create PDF cache key
   */
  private createPDFKey(url: string): string {
    const hash = createHash('sha256').update(`pdf:${url}`).digest('hex').substring(0, 16)
    return `pdf:${hash}`
  }

  /**
   * Create image cache key
   */
  private createImageKey(url: string): string {
    const hash = createHash('sha256').update(`image:${url}`).digest('hex').substring(0, 16)
    return `image:${hash}`
  }
}
