import { GoogleGenerativeAI } from '@google/generative-ai'
import { getEmbeddingConfig, validateEmbeddingConfig } from './EmbeddingConfig'

/**
 * Multimodal embedding service using real embedding models
 */
export class EmbeddingService {
  private genAI: GoogleGenerativeAI | null = null
  private config: ReturnType<typeof getEmbeddingConfig>

  constructor() {
    const validation = validateEmbeddingConfig()
    if (!validation.valid) {
      throw new Error(`Embedding configuration invalid: ${validation.error}`)
    }

    this.config = getEmbeddingConfig()

    // Initialize Google AI if using Google provider
    if (this.config.provider === 'google' && this.config.apiKey) {
      this.genAI = new GoogleGenerativeAI(this.config.apiKey)
    }
  }

  /**
   * Generate embedding for text using real embedding API
   */
  async embedText(text: string): Promise<number[]> {
    try {
      if (!text || text.trim().length === 0) {
        throw new Error('Text cannot be empty')
      }

      // Truncate text to reasonable length (most APIs have limits)
      const maxLength = 8000
      const truncatedText = text.length > maxLength ? text.substring(0, maxLength) : text

      switch (this.config.provider) {
        case 'google':
          return await this.embedTextGoogle(truncatedText)
        
        case 'openai':
          return await this.embedTextOpenAI(truncatedText)
        
        case 'local':
          return await this.embedTextLocal(truncatedText)
        
        default:
          throw new Error(`Unsupported embedding provider: ${this.config.provider}`)
      }
    } catch (error: any) {
      console.error('[EmbeddingService] Error embedding text:', error)
      throw new Error(`Failed to embed text: ${error.message}`)
    }
  }

  /**
   * Google text-embedding-004 via REST API
   */
  private async embedTextGoogle(text: string): Promise<number[]> {
    if (!this.genAI) {
      throw new Error('Google AI not initialized')
    }

    try {
      // Use Google's text-embedding-004 model via REST API
      const apiKey = this.config.apiKey
      if (!apiKey) {
        throw new Error('GEMINI_API_KEY is required')
      }

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'models/text-embedding-004',
            content: {
              parts: [{ text }],
            },
          }),
        }
      )

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(`Google embedding API error: ${response.status} ${JSON.stringify(errorData)}`)
      }

      const data = await response.json()
      
      if (!data.embedding || !data.embedding.values) {
        throw new Error('Invalid response from Google embedding API')
      }

      return data.embedding.values
    } catch (error: any) {
      console.error('[EmbeddingService] Google embedding error:', error)
      // Fallback: use Gemini to generate description, then hash-based embedding
      console.warn('[EmbeddingService] Falling back to description-based embedding')
      return this.embedTextFallback(text)
    }
  }

  /**
   * OpenAI text-embedding-3-small
   */
  private async embedTextOpenAI(text: string): Promise<number[]> {
    const apiKey = this.config.apiKey
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is required')
    }

    try {
      const response = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model,
          input: text,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(`OpenAI embedding API error: ${response.status} ${JSON.stringify(errorData)}`)
      }

      const data = await response.json()
      
      if (!data.data || !data.data[0] || !data.data[0].embedding) {
        throw new Error('Invalid response from OpenAI embedding API')
      }

      return data.data[0].embedding
    } catch (error: any) {
      console.error('[EmbeddingService] OpenAI embedding error:', error)
      throw error
    }
  }

  /**
   * Local embedding (placeholder for future implementation)
   */
  private async embedTextLocal(text: string): Promise<number[]> {
    // Placeholder for local embedding model
    // Could use sentence-transformers via API or local model
    console.warn('[EmbeddingService] Local embedding not implemented, using fallback')
    return this.embedTextFallback(text)
  }

  /**
   * Fallback embedding using description + hash-based vector
   * Used when primary embedding API fails
   */
  private async embedTextFallback(text: string): Promise<number[]> {
    if (!this.genAI) {
      // If no Google AI, use pure hash-based
      return this.textToEmbedding(text)
    }

    try {
      // Generate description using Gemini
      const model = this.genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' })
      const prompt = `Create a concise, searchable representation of this content in 2-3 sentences:

${text.substring(0, 2000)}

Representation:`

      const result = await model.generateContent(prompt)
      const response = await result.response
      const representation = response.text().trim()

      return this.textToEmbedding(representation)
    } catch (error: any) {
      console.error('[EmbeddingService] Fallback embedding error:', error)
      // Last resort: hash the original text
      return this.textToEmbedding(text)
    }
  }

  /**
   * Generate embedding for image
   * Strategy: Generate a detailed text description using Vision API, then embed that description
   */
  async embedImage(imageBase64: string, mimeType: string = 'image/png'): Promise<number[]> {
    if (!imageBase64 || imageBase64.trim().length === 0) {
      throw new Error('Image data is empty')
    }

    try {
      if (!this.genAI) {
        throw new Error('Google AI not initialized for image embedding')
      }

      const model = this.genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' })

      const prompt = `Describe this image in detail for search purposes. Include:
- Main subjects and objects
- Text content if visible (OCR)
- Colors, layout, composition
- Context and purpose
- Any diagrams, charts, or structured information

Provide a comprehensive, searchable description:`

      let cleanBase64 = imageBase64.trim()
      if (cleanBase64.startsWith('data:')) {
        const parts = cleanBase64.split(',')
        if (parts.length === 2) {
          cleanBase64 = parts[1]
        }
      }

      const imagePart = {
        inlineData: {
          data: cleanBase64,
          mimeType,
        },
      }

      const result = await model.generateContent([prompt, imagePart])
      const response = await result.response
      const description = response.text().trim()

      console.log(`[EmbeddingService] Generated image description (${description.length} chars)`)

      return this.embedText(description)
    } catch (error: any) {
      console.error('[EmbeddingService] Error embedding image:', error)
      const errorMsg = error.message || String(error)
      if (errorMsg.toLowerCase().includes('image') || errorMsg.toLowerCase().includes('vision') || errorMsg.toLowerCase().includes('Unsupported') || errorMsg.toLowerCase().includes('not.*found')) {
        throw new Error(`Image processing error: ${errorMsg}`)
      }
      throw new Error(`Failed to embed image: ${errorMsg}`)
    }
  }

  /**
   * Generate multimodal embedding (text + optional image)
   */
  async embedMultimodal(text: string, imageBase64?: string, mimeType?: string): Promise<number[]> {
    if (imageBase64) {
      // Combine text with image description
      const imageEmbedding = await this.embedImage(imageBase64, mimeType)
      const textEmbedding = await this.embedText(text)
      
      // Combine embeddings (simple average for now)
      // In production, use proper multimodal embedding model
      return this.combineEmbeddings([textEmbedding, imageEmbedding])
    } else {
      return this.embedText(text)
    }
  }

  /**
   * Convert text to embedding vector (fallback hash-based implementation)
   * Used only when primary embedding APIs fail
   */
  private textToEmbedding(text: string): number[] {
    const dimension = this.config.dimension
    const vector: number[] = new Array(dimension).fill(0)
    
    // Improved hash-based embedding for fallback
    let hash = 0
    for (let i = 0; i < text.length; i++) {
      const char = text.charCodeAt(i)
      hash = ((hash << 5) - hash) + char
      hash = hash & hash // Convert to 32-bit integer
    }
    
    // Use hash to seed vector values
    const seed = Math.abs(hash)
    for (let i = 0; i < dimension; i++) {
      // Generate pseudo-random values based on seed and position
      const pseudoRandom = Math.sin(seed + i) * 10000
      vector[i] = pseudoRandom - Math.floor(pseudoRandom)
    }
    
    // Normalize to unit vector
    const magnitude = Math.sqrt(vector.reduce((sum, val) => sum + val * val, 0))
    if (magnitude > 0) {
      return vector.map(val => val / magnitude)
    }
    
    return vector
  }

  /**
   * Combine multiple embeddings (simple average)
   */
  private combineEmbeddings(embeddings: number[][]): number[] {
    if (embeddings.length === 0) return []
    if (embeddings.length === 1) return embeddings[0]

    const dimension = embeddings[0].length
    const combined = new Array(dimension).fill(0)

    for (const embedding of embeddings) {
      for (let i = 0; i < dimension; i++) {
        combined[i] += embedding[i]
      }
    }

    // Average
    for (let i = 0; i < dimension; i++) {
      combined[i] /= embeddings.length
    }

    // Normalize
    const magnitude = Math.sqrt(combined.reduce((sum, val) => sum + val * val, 0))
    if (magnitude > 0) {
      return combined.map(val => val / magnitude)
    }

    return combined
  }
}
