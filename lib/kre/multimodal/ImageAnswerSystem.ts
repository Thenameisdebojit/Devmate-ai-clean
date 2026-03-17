/**
 * Image Answer System
 * Collects relevant images, generates captions, links to sources
 */

import { GroundedAnswer } from '../generation/types'
import { BuiltContext } from '../context/types'
import { ImageAnswer } from './types'
import { ImageCaptioner } from './ImageCaptioner'
import { ImageRetriever } from '../retrievers/ImageRetriever'
import { ContextChunk } from '../ContextChunk'
import { KREImageProcessor } from './KREImageProcessor'

export class ImageAnswerSystem {
  private captioner: ImageCaptioner
  private imageRetriever: ImageRetriever
  private kreImageProcessor: KREImageProcessor

  constructor() {
    this.captioner = new ImageCaptioner()
    this.imageRetriever = new ImageRetriever()
    this.kreImageProcessor = new KREImageProcessor()
  }

  /**
   * Collect images from grounded answer, context, and web sources
   */
  async collectImages(
    groundedAnswer: GroundedAnswer,
    context: BuiltContext,
    query: string,
    userId: string,
    groupIds?: string[]
  ): Promise<ImageAnswer[]> {
    const images: ImageAnswer[] = []
    const sourcesUsed: string[] = []
    let imagesDropped = 0

    // 1. Collect images from citations (highest priority)
    console.log('[ImageAnswerSystem] Collecting images from', groundedAnswer.citations.length, 'citations')
    for (const citation of groundedAnswer.citations) {
      const imageUrl = this.extractImageUrl(citation, context)
      if (imageUrl) {
        const contextCitation = context.citations.find(c => String(c.id) === String(citation.chunk_id))
        const citationId = contextCitation?.id || String(citation.chunk_id)
        
        // Generate LLM caption
        const caption = await this.captioner.generateCaption(imageUrl, context, citationId, query)
        const imageType = this.captioner.detectImageType(imageUrl, context)

        // Enhanced vision analysis if image buffer is available
        let enhancedMetadata: ImageAnswer['metadata'] = {
          type: imageType,
        }

        // Try to fetch image for enhanced analysis (optional, non-blocking)
        try {
          const imageResponse = await fetch(imageUrl, { signal: AbortSignal.timeout(5000) })
          if (imageResponse.ok) {
            const imageBuffer = Buffer.from(await imageResponse.arrayBuffer())
            const visionAnalysis = await this.kreImageProcessor.analyzeImageType(imageBuffer)
            
            enhancedMetadata = {
              type: imageType,
              diagramType: visionAnalysis.diagramType,
              uiElements: visionAnalysis.uiElements,
            }
          }
        } catch (error: any) {
          // Non-blocking: continue without enhanced analysis
          console.debug('[ImageAnswerSystem] Enhanced vision analysis skipped:', error.message)
        }

        images.push({
          url: imageUrl,
          caption,
          source: citation.source,
          citationId,
          thumbnailUrl: imageUrl,
          metadata: enhancedMetadata,
        })
        
        if (!sourcesUsed.includes(citation.source)) {
          sourcesUsed.push(citation.source)
        }
        console.log('[ImageAnswerSystem] Added image from citation:', imageUrl)
      }
    }
    console.log('[ImageAnswerSystem] Collected', images.length, 'images from citations')

    // 2. Collect images from context that might not be cited
    console.log('[ImageAnswerSystem] Collecting images from', context.citations.length, 'context citations')
    for (const citation of context.citations) {
      if (citation.imageUrl && !images.some(img => img.url === citation.imageUrl)) {
        const caption = await this.captioner.generateCaption(citation.imageUrl, context, citation.id, query)
        const imageType = this.captioner.detectImageType(citation.imageUrl, context)

        images.push({
          url: citation.imageUrl,
          caption,
          source: citation.source,
          citationId: citation.id,
          thumbnailUrl: citation.imageUrl,
          metadata: {
            type: imageType,
          },
        })
        
        if (!sourcesUsed.includes(citation.source)) {
          sourcesUsed.push(citation.source)
        }
        console.log('[ImageAnswerSystem] Added image from context:', citation.imageUrl)
      }
    }
    console.log('[ImageAnswerSystem] Total images after context collection:', images.length)

    // 3. Retrieve images from web sources (Bing, Tavily, local KB)
    try {
      console.log('[ImageAnswerSystem] Retrieving images from web sources for query:', query)
      const webImageChunks = await this.imageRetriever.retrieve(query, userId, groupIds)
      console.log('[ImageAnswerSystem] Retrieved', webImageChunks.length, 'image chunks from ImageRetriever')
      
      for (const chunk of webImageChunks) {
        // Skip if already collected
        if (images.some(img => img.url === chunk.url || img.url === chunk.metadata?.imageUrl)) {
          continue
        }

        // Extract image URL
        const imageUrl = chunk.metadata?.imageUrl || chunk.url
        if (!imageUrl) {
          console.warn('[ImageAnswerSystem] Chunk has no image URL:', chunk)
          continue
        }

        // RELAXED: Check relevance (lower threshold for web images)
        const isRelevant = this.isImageRelevant(chunk, groundedAnswer, context, query)
        
        if (!isRelevant) {
          imagesDropped++
          console.log('[ImageAnswerSystem] Image not relevant, dropping:', imageUrl)
          continue
        }
        
        console.log('[ImageAnswerSystem] Image is relevant, processing:', imageUrl)

        // Generate LLM caption
        const caption = await this.captioner.generateCaption(imageUrl, context, chunk.id || '', query)
        const imageType = this.captioner.detectImageType(imageUrl, context)

        // Determine source
        let source = 'web'
        if (chunk.source === 'image' && chunk.metadata?.fileName) {
          source = 'kb'
        } else if (chunk.url?.includes('bing')) {
          source = 'web'
        }

        images.push({
          url: imageUrl,
          caption,
          source,
          citationId: chunk.id || '',
          thumbnailUrl: chunk.metadata?.thumbnailUrl || imageUrl,
          metadata: {
            type: imageType,
          },
        })

        if (!sourcesUsed.includes(source)) {
          sourcesUsed.push(source)
        }
      }
    } catch (error: any) {
      console.warn('[ImageAnswerSystem] Web image retrieval failed:', error.message)
    }

    // 4. Verify all images have sources
    const verifiedImages = images.filter(img => {
      if (!img.source || !img.url) {
        imagesDropped++
        return false
      }
      return true
    })

    // 5. Score and rank images by relevance
    const scoredImages = verifiedImages.map(img => ({
      image: img,
      score: this.scoreImageRelevance(img, groundedAnswer, context, query),
    }))

    // Sort by score (highest first)
    scoredImages.sort((a, b) => b.score - a.score)

    // 6. Limit to 5-10 most relevant images (increased for better coverage)
    const topImages = scoredImages.slice(0, 10).map(item => item.image)

    const captionGenerated = topImages.filter(img => img.caption && img.caption !== 'Image from source').length

    console.log('[ImageAnswerSystem]', JSON.stringify({
      imageCount: topImages.length,
      sourcesUsed,
      captionGenerated,
      imagesDropped,
      timestamp: Date.now()
    }))

    return topImages
  }

  /**
   * Check if image is relevant to the query/answer
   * RELAXED: Lower threshold for web images, more lenient matching
   */
  private isImageRelevant(
    chunk: ContextChunk,
    groundedAnswer: GroundedAnswer,
    context: BuiltContext,
    query: string
  ): boolean {
    // Check if cited in answer (highest priority)
    const isCited = groundedAnswer.citations.some(c => {
      const contextCitation = context.citations.find(ctx => String(ctx.id) === String(c.chunk_id))
      return contextCitation?.imageUrl === chunk.url || contextCitation?.imageUrl === chunk.metadata?.imageUrl
    })

    if (isCited) {
      console.log('[ImageAnswerSystem] Image is cited, accepting:', chunk.url)
      return true
    }

    // Check if mentioned in context
    const isMentioned = context.contextText.toLowerCase().includes(chunk.content?.toLowerCase() || '')

    if (isMentioned) {
      console.log('[ImageAnswerSystem] Image mentioned in context, accepting:', chunk.url)
      return true
    }

    // Check similarity to query (simple keyword match)
    const queryWords = query.toLowerCase().split(/\s+/).filter(w => w.length > 2) // Filter short words
    const chunkWords = (chunk.content || chunk.metadata?.caption || '').toLowerCase()
    const matches = queryWords.filter(word => chunkWords.includes(word)).length
    const similarity = queryWords.length > 0 ? matches / queryWords.length : 0

    // RELAXED: Lower threshold for web images (0.2 instead of 0.3)
    // For KB images, still require higher similarity (0.4)
    const threshold = chunk.source === 'web' ? 0.2 : 0.4
    
    const isRelevant = similarity > threshold
    console.log('[ImageAnswerSystem] Image relevance check:', {
      url: chunk.url,
      source: chunk.source,
      similarity: similarity.toFixed(2),
      threshold,
      isRelevant,
    })
    
    return isRelevant
  }

  /**
   * Score image relevance (0-1)
   */
  private scoreImageRelevance(
    image: ImageAnswer,
    groundedAnswer: GroundedAnswer,
    context: BuiltContext,
    query: string
  ): number {
    let score = 0

    // Cited images get highest score
    if (groundedAnswer.citations.some(c => String(c.chunk_id) === image.citationId)) {
      score += 0.5
    }

    // Images from context get medium score
    if (context.citations.some(c => c.imageUrl === image.url)) {
      score += 0.3
    }

    // Images with good captions get bonus
    if (image.caption && image.caption.length > 20 && image.caption !== 'Image from source') {
      score += 0.2
    }

    return Math.min(1, score)
  }

  /**
   * Extract image URL from citation
   */
  private extractImageUrl(
    citation: GroundedAnswer['citations'][0],
    context: BuiltContext
  ): string | null {
    // Check if citation has imageUrl in metadata
    // Match by chunk_id (citation.chunk_id is number, context.citation.id is string)
    const contextCitation = context.citations.find(c => String(c.id) === String(citation.chunk_id))
    if (contextCitation?.imageUrl) {
      return contextCitation.imageUrl
    }

    // Check if URL is an image
    if (citation.url) {
      const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg']
      const urlLower = citation.url.toLowerCase()
      if (imageExtensions.some(ext => urlLower.includes(ext))) {
        return citation.url
      }
    }

    return null
  }

  /**
   * Verify image sources
   */
  private verifyImageSources(images: ImageAnswer[]): {
    verified: ImageAnswer[]
    dropped: number
  } {
    const verified: ImageAnswer[] = []
    let dropped = 0

    for (const image of images) {
      if (!image.source || !image.url) {
        dropped++
        continue
      }
      verified.push(image)
    }

    return { verified, dropped }
  }
}
