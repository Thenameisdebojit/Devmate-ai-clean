/**
 * Image Captioner
 * Generates captions for images using context
 */

import { CitationReference } from '../generation/types'
import { BuiltContext } from '../context/types'

export class ImageCaptioner {
  /**
   * Generate caption for image from context
   */
  generateCaption(
    imageUrl: string,
    context: BuiltContext,
    citationId?: string
  ): string {
    // Find relevant context for this image
    const relevantCitations = context.citations.filter(c => {
      if (citationId && c.id === citationId) return true
      return c.imageUrl === imageUrl || c.url === imageUrl
    })

    if (relevantCitations.length === 0) {
      return 'Image from source'
    }

    // Use citation snippet as caption
    const citation = relevantCitations[0]
    if (citation.snippet && citation.snippet.length > 0) {
      // Use snippet, limit to 150 chars
      return citation.snippet.length > 150
        ? citation.snippet.substring(0, 150) + '...'
        : citation.snippet
    }

    // Fallback to source info
    if (citation.fileName) {
      return `Image from ${citation.fileName}`
    }
    if (citation.url) {
      return `Image from ${citation.url}`
    }

    return 'Image from source'
  }

  /**
   * Detect image type (diagram, chart, screenshot, photo)
   */
  detectImageType(imageUrl: string, context: BuiltContext): 'diagram' | 'chart' | 'screenshot' | 'photo' {
    const urlLower = imageUrl.toLowerCase()

    // Check URL patterns
    if (urlLower.includes('diagram') || urlLower.includes('architecture')) {
      return 'diagram'
    }
    if (urlLower.includes('chart') || urlLower.includes('graph')) {
      return 'chart'
    }
    if (urlLower.includes('screenshot') || urlLower.includes('screen')) {
      return 'screenshot'
    }

    // Check context metadata
    const relevantCitation = context.citations.find(c => c.imageUrl === imageUrl)
    if (relevantCitation) {
      // Could check metadata if available
    }

    return 'photo' // Default
  }
}
