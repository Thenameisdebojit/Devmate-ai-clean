/**
 * Image Answer System
 * Collects relevant images, generates captions, links to sources
 */

import { GroundedAnswer } from '../generation/types'
import { BuiltContext } from '../context/types'
import { ImageAnswer } from './types'
import { ImageCaptioner } from './ImageCaptioner'

export class ImageAnswerSystem {
  private captioner: ImageCaptioner

  constructor() {
    this.captioner = new ImageCaptioner()
  }

  /**
   * Collect images from grounded answer and context
   */
  collectImages(
    groundedAnswer: GroundedAnswer,
    context: BuiltContext
  ): ImageAnswer[] {
    const images: ImageAnswer[] = []

    // Collect images from citations
    for (const citation of groundedAnswer.citations) {
      // Check if citation has image URL
      const imageUrl = this.extractImageUrl(citation, context)
      if (imageUrl) {
        // Find matching context citation by chunk_id
        const contextCitation = context.citations.find(c => String(c.id) === String(citation.chunk_id))
        const citationId = contextCitation?.id || String(citation.chunk_id)
        
        const caption = this.captioner.generateCaption(imageUrl, context, citationId)
        const imageType = this.captioner.detectImageType(imageUrl, context)

        images.push({
          url: imageUrl,
          caption,
          source: citation.source,
          citationId,
          thumbnailUrl: imageUrl, // Could generate thumbnail
          metadata: {
            type: imageType,
          },
        })
      }
    }

    // Also collect images from context that might not be cited
    for (const citation of context.citations) {
      if (citation.imageUrl && !images.some(img => img.url === citation.imageUrl)) {
        const caption = this.captioner.generateCaption(citation.imageUrl, context, citation.id)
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
      }
    }

    // Deduplicate by URL
    const uniqueImages = this.deduplicateImages(images)

    console.log(`[ImageAnswerSystem] Collected ${uniqueImages.length} images`)
    return uniqueImages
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
   * Deduplicate images by URL
   */
  private deduplicateImages(images: ImageAnswer[]): ImageAnswer[] {
    const seen = new Set<string>()
    const unique: ImageAnswer[] = []

    for (const image of images) {
      if (!seen.has(image.url)) {
        seen.add(image.url)
        unique.push(image)
      }
    }

    return unique
  }
}
