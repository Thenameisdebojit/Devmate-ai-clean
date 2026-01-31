/**
 * Image Captioner
 * Generates captions for images using context
 */

import { CitationReference } from '../generation/types'
import { BuiltContext } from '../context/types'

export class ImageCaptioner {
  /**
   * Generate caption for image using LLM (with fallback to context)
   */
  async generateCaption(
    imageUrl: string,
    context: BuiltContext,
    citationId?: string,
    query?: string
  ): Promise<string> {
    // Find relevant context for this image
    const relevantCitations = context.citations.filter(c => {
      if (citationId && c.id === citationId) return true
      return c.imageUrl === imageUrl || c.url === imageUrl
    })

    // Get context snippet
    const citation = relevantCitations[0]
    const contextSnippet = citation?.snippet || context.contextText.substring(0, 300)

    // Try LLM caption generation
    try {
      const hasGemini = !!process.env.GEMINI_API_KEY
      const hasOpenAI = !!process.env.OPENAI_API_KEY

      if (!hasGemini && !hasOpenAI) {
        // Fallback to context snippet
        return this.fallbackCaption(contextSnippet, citation)
      }

      const prompt = `Generate a concise caption (max 100 characters) for this image based on the context.

Context: ${contextSnippet}
${query ? `Query: ${query}` : ''}
Image URL: ${imageUrl}

Return only the caption text, no quotes or explanations.`

      let caption = ''

      if (hasGemini) {
        const { GoogleGenerativeAI } = await import('@google/generative-ai')
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)
        const model = genAI.getGenerativeModel({
          model: 'gemini-2.0-flash-exp',
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 100,
          },
        })
        const result = await model.generateContent(prompt)
        caption = (await result.response).text().trim()
      } else if (hasOpenAI) {
        const OpenAI = (await import('openai')).default
        const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
        const response = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content: 'You are a helpful assistant that generates concise image captions. Return only the caption text, max 100 characters.',
            },
            {
              role: 'user',
              content: prompt,
            },
          ],
          temperature: 0.3,
          max_tokens: 100,
        })
        caption = response.choices[0]?.message?.content?.trim() || ''
      }

      // Validate and clean caption
      if (caption && caption.length > 0 && caption.length <= 150) {
        // Remove quotes if present
        caption = caption.replace(/^["']|["']$/g, '')
        return caption
      }

      // Fallback if LLM caption is invalid
      return this.fallbackCaption(contextSnippet, citation)
    } catch (error: any) {
      console.warn('[ImageCaptioner] LLM caption generation failed:', error.message)
      // Fallback to context snippet
      return this.fallbackCaption(contextSnippet, citation)
    }
  }

  /**
   * Fallback caption from context snippet
   */
  private fallbackCaption(contextSnippet: string, citation?: any): string {
    if (contextSnippet && contextSnippet.length > 0) {
      // Use snippet, limit to 150 chars
      return contextSnippet.length > 150
        ? contextSnippet.substring(0, 150) + '...'
        : contextSnippet
    }

    // Fallback to source info
    if (citation?.fileName) {
      return `Image from ${citation.fileName}`
    }
    if (citation?.url) {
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
