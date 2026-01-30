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
      return []
    }

    const allChunks: ContextChunk[] = []

    // Search in parallel: Bing and local KB
    const [bingChunks, localChunks] = await Promise.all([
      this.searchBing(query),
      this.searchLocalImages(query, userId, groupIds),
    ])

    allChunks.push(...bingChunks, ...localChunks)

    console.log(`[ImageRetriever] Retrieved ${allChunks.length} image chunks`)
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
}
