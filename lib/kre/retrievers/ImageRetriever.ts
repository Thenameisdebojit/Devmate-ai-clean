/**
 * Image Retriever
 * Searches for images via Bing Image Search and local diagrams
 */

import { ContextChunk } from '../ContextChunk'
import { getKREConfig } from '../config'
import { getVectorStore } from '../../rag/VectorStore'
import { EmbeddingService } from '../../rag/EmbeddingService'

export interface BingImageResult {
  name: string
  thumbnailUrl: string
  contentUrl: string
  hostPageUrl: string
  contentSize?: string
  encodingFormat?: string
  width?: number
  height?: number
}

export class ImageRetriever {
  private embeddingService: EmbeddingService
  private config = getKREConfig()
  private bingApiKey: string | null = null
  private bingEndpoint = 'https://api.bing.microsoft.com/v7.0/images/search'

  constructor() {
    this.embeddingService = new EmbeddingService()
    this.bingApiKey = process.env.BING_SEARCH_API_KEY || null
  }

  /**
   * Retrieve images from web and local sources
   */
  async retrieve(query: string, userId: string, groupIds: string[] | undefined): Promise<ContextChunk[]> {
    if (!this.config.imageSearchEnabled) {
      console.log('[ImageRetriever] Image search disabled')
      return []
    }

    const allChunks: ContextChunk[] = []

    // Search in parallel: Bing, Tavily, and local KB
    const [bingChunks, tavilyChunks, localChunks] = await Promise.all([
      this.searchBing(query),
      this.searchTavilyImages(query),
      this.searchLocalImages(query, userId, groupIds),
    ])

    allChunks.push(...bingChunks, ...tavilyChunks, ...localChunks)

    console.log(`[ImageRetriever] Retrieved ${allChunks.length} image chunks (Bing: ${bingChunks.length}, Tavily: ${tavilyChunks.length}, Local: ${localChunks.length})`)
    return allChunks
  }

  /**
   * Search Bing Image Search
   */
  private async searchBing(query: string): Promise<ContextChunk[]> {
    if (!this.bingApiKey || !this.config.bingEnabled) {
      return []
    }

    const chunks: ContextChunk[] = []

    try {
      const url = new URL(this.bingEndpoint)
      url.searchParams.set('q', query)
      url.searchParams.set('count', '10')
      url.searchParams.set('safeSearch', 'Moderate')

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Ocp-Apim-Subscription-Key': this.bingApiKey,
        },
      })

      if (!response.ok) {
        throw new Error(`Bing API error: ${response.status}`)
      }

      const data = await response.json()

      const results: BingImageResult[] = data.value || []

      for (const result of results) {
        chunks.push(
          ContextChunk.create({
            content: result.name || 'Image',
            source: 'image',
            url: result.contentUrl,
            confidence: 0.7,
            modality: 'image',
            metadata: {
              imageUrl: result.contentUrl,
              caption: result.name,
              url: result.hostPageUrl,
              fileName: result.name,
            },
          })
        )
      }

      console.log(`[ImageRetriever] Found ${chunks.length} images from Bing`)
    } catch (error: any) {
      console.warn('[ImageRetriever] Bing search failed:', error.message)
    }

    return chunks
  }

  /**
   * Search local images from knowledge base
   */
  private async searchLocalImages(
    query: string,
    userId: string,
    groupIds: string[] | undefined
  ): Promise<ContextChunk[]> {
    const chunks: ContextChunk[] = []

    try {
      // Search vector store for image modality
      const { getVectorStore } = await import('../../rag/VectorStore')
      const { AccessControl } = await import('../../rag/AccessControl')
      const vectorStore = getVectorStore()
      const accessControl = new AccessControl()

      const userGroupIds = groupIds || await accessControl.getUserGroups(userId)

      // Generate query embedding
      const queryEmbedding = await this.embeddingService.embedText(query)

      // Search for images
      const results = await vectorStore.search(queryEmbedding, {
        limit: 10,
        userId,
        groupIds: userGroupIds,
        modality: 'image',
        domain: 'general',
        minScore: 0.5,
      })

      for (const result of results) {
        const metadata = result.content?.metadata || {}
        const fileName = metadata.filename || metadata.fileName || 'Unknown'

        chunks.push(
          ContextChunk.create({
            content: result.content?.caption || result.content?.extracted_text || 'Image',
            source: 'image',
            confidence: result.score,
            modality: 'image',
            metadata: {
              fileName,
              caption: result.content?.caption,
              chunkId: metadata.chunkId,
              diagramType: metadata.diagram_type,
            },
          })
        )
      }

      console.log(`[ImageRetriever] Found ${chunks.length} local images from KB`)
    } catch (error: any) {
      console.warn('[ImageRetriever] Local image search failed:', error.message)
    }

    return chunks
  }

  /**
   * Search Tavily for images (if API key available)
   */
  private async searchTavilyImages(query: string): Promise<ContextChunk[]> {
    const tavilyApiKey = process.env.TAVILY_API_KEY
    if (!tavilyApiKey || !this.config.tavilyEnabled) {
      return []
    }

    const chunks: ContextChunk[] = []

    try {
      const response = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          api_key: tavilyApiKey,
          query,
          search_depth: 'basic',
          max_results: 10,
          include_answer: false,
          include_images: true, // Enable image search
        }),
      })

      if (!response.ok) {
        throw new Error(`Tavily API error: ${response.status}`)
      }

      const data = await response.json()

      // Tavily returns images in the response
      if (data.images && Array.isArray(data.images)) {
        for (const imageUrl of data.images.slice(0, 10)) {
          chunks.push(
            ContextChunk.create({
              content: `Image related to: ${query}`,
              source: 'web',
              url: imageUrl,
              confidence: 0.6,
              modality: 'image',
              metadata: {
                imageUrl,
                caption: `Image related to: ${query}`,
                fileName: imageUrl.split('/').pop() || 'image',
              },
            })
          )
        }
      }

      console.log(`[ImageRetriever] Found ${chunks.length} images from Tavily`)
    } catch (error: any) {
      console.warn('[ImageRetriever] Tavily image search failed:', error.message)
    }

    return chunks
  }
}
