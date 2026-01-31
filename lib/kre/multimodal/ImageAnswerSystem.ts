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

export class ImageAnswerSystem {
  private captioner: ImageCaptioner
  private imageRetriever: ImageRetriever

  constructor() {
    this.captioner = new ImageCaptioner()
    this.imageRetriever = new ImageRetriever()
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
    for (const citation of groundedAnswer.citations) {
      const imageUrl = this.extractImageUrl(citation, context)
      if (imageUrl) {
        const contextCitation = context.citations.find(c => String(c.id) === String(citation.chunk_id))
        const citationId = contextCitation?.id || String(citation.chunk_id)
        
        // Generate LLM caption
        const caption = await this.captioner.generateCaption(imageUrl, context, citationId, query)
        const imageType = this.captioner.detectImageType(imageUrl, context)

        images.push({
          url: imageUrl,
          caption,
          source: citation.source,
          citationId,
          thumbnailUrl: imageUrl,
          metadata: {
            type: imageType,
          },
        })
        
        if (!sourcesUsed.includes(citation.source)) {
          sourcesUsed.push(citation.source)
        }
      }
    }

    // 2. Collect images from context that might not be cited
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
      }
    }

    // 3. Retrieve images from web sources (Bing, local KB)
    try {
      const webImageChunks = await this.imageRetriever.retrieve(query, userId, groupIds)
      
      for (const chunk of webImageChunks) {
        // Skip if already collected
        if (images.some(img => img.url === chunk.url || img.url === chunk.metadata?.imageUrl)) {
          continue
        }

        // Extract image URL
        const imageUrl = chunk.metadata?.imageUrl || chunk.url
        if (!imageUrl) continue

        // Check relevance: must be cited OR have high similarity OR mentioned in context
        const isRelevant = this.isImageRelevant(chunk, groundedAnswer, context, query)
        
        if (!isRelevant) {
          imagesDropped++
          continue
        }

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

    // 6. Limit to 3-5 most relevant images
    const topImages = scoredImages.slice(0, 5).map(item => item.image)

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
   */
  private isImageRelevant(
    chunk: ContextChunk,
    groundedAnswer: GroundedAnswer,
    context: BuiltContext,
    query: string
  ): boolean {
    // Check if cited in answer
    const isCited = groundedAnswer.citations.some(c => {
      const contextCitation = context.citations.find(ctx => String(ctx.id) === String(c.chunk_id))
      return contextCitation?.imageUrl === chunk.url || contextCitation?.imageUrl === chunk.metadata?.imageUrl
    })

    if (isCited) return true

    // Check if mentioned in context
    const isMentioned = context.contextText.toLowerCase().includes(chunk.content?.toLowerCase() || '')

    if (isMentioned) return true

    // Check similarity to query (simple keyword match)
    const queryWords = query.toLowerCase().split(/\s+/)
    const chunkWords = (chunk.content || '').toLowerCase()
    const matches = queryWords.filter(word => chunkWords.includes(word)).length
    const similarity = matches / queryWords.length

    return similarity > 0.3 // At least 30% keyword overlap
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
