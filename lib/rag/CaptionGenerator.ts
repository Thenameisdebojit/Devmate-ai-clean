import { GoogleGenerativeAI } from '@google/generative-ai'

/**
 * Generates captions for images using Gemini Vision API
 */
export class CaptionGenerator {
  private genAI: GoogleGenerativeAI

  constructor() {
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured')
    }
    this.genAI = new GoogleGenerativeAI(apiKey)
  }

  /**
   * Generate a descriptive caption for an image
   */
  async generateCaption(imageBase64: string, mimeType: string = 'image/png'): Promise<string> {
    if (!imageBase64 || imageBase64.trim().length === 0) {
      throw new Error('Image data is empty')
    }

    try {
      const model = this.genAI.getGenerativeModel({ 
        model: 'gemini-2.0-flash-exp' // or 'gemini-1.5-pro-vision'
      })

      let cleanBase64 = imageBase64.trim()
      if (cleanBase64.startsWith('data:')) {
        const parts = cleanBase64.split(',')
        if (parts.length === 2) {
          cleanBase64 = parts[1]
        }
      }

      const prompt = `Describe this image in detail. Focus on:
- What objects, people, or scenes are visible
- Text content if any (OCR)
- Colors, layout, and composition
- Any technical diagrams, charts, or data visualizations
- Context and purpose if apparent

Provide a comprehensive description that would help someone understand what this image contains.`

      const imagePart = {
        inlineData: {
          data: cleanBase64,
          mimeType,
        },
      }

      const result = await model.generateContent([prompt, imagePart])
      const response = await result.response
      const caption = response.text()

      return caption.trim()
    } catch (error: any) {
      console.error('[CaptionGenerator] Error generating caption:', error)
      const msg = error.message || String(error)
      if (msg.toLowerCase().includes('image') || msg.toLowerCase().includes('vision') || msg.toLowerCase().includes('Unsupported') || msg.toLowerCase().includes('not.*found') || msg.toLowerCase().includes('cannot read')) {
        throw new Error(`Image captioning failed: ${msg}`)
      }
      throw new Error(`Failed to generate caption: ${msg}`)
    }
  }

  /**
   * Generate tags for an image based on its content
   */
  async generateTags(imageBase64: string, mimeType: string = 'image/png'): Promise<string[]> {
    try {
      const model = this.genAI.getGenerativeModel({ 
        model: 'gemini-2.0-flash-exp'
      })

      const prompt = `Analyze this image and provide 3-5 relevant tags (single words or short phrases) that describe its content, separated by commas. Focus on:
- Main subjects or objects
- Document type (if applicable)
- Technical domain (if applicable)
- Visual characteristics

Return only the tags, comma-separated, no other text.`

      const imagePart = {
        inlineData: {
          data: imageBase64,
          mimeType,
        },
      }

      const result = await model.generateContent([prompt, imagePart])
      const response = await result.response
      const tagsText = response.text().trim()

      return tagsText.split(',').map(tag => tag.trim()).filter(tag => tag.length > 0)
    } catch (error: any) {
      console.error('[CaptionGenerator] Error generating tags:', error)
      return [] // Return empty tags on error
    }
  }

  /**
   * Analyze image for diagram type, UI elements, etc.
   */
  async analyzeVision(
    imageBase64: string,
    mimeType: string = 'image/png'
  ): Promise<{
    diagramType?: string
    uiElements?: string[]
  }> {
    try {
      const model = this.genAI.getGenerativeModel({ 
        model: 'gemini-2.0-flash-exp'
      })

      const prompt = `Analyze this image and identify:
1. If it's a diagram, what type? (flowchart, ERD, sequence diagram, architecture diagram, UML, etc.) or "none"
2. If it's a UI screenshot, list UI elements (buttons, forms, navigation, modals, etc.) or "none"
3. If it's an error screenshot, describe the error type

Respond in JSON format:
{
  "diagram_type": "flowchart" | "ERD" | "sequence" | "architecture" | "UML" | "none",
  "ui_elements": ["button", "form", ...] or []
}`

      const imagePart = {
        inlineData: {
          data: imageBase64,
          mimeType,
        },
      }

      const result = await model.generateContent([prompt, imagePart])
      const response = await result.response
      const text = response.text().trim()

      // Try to parse JSON response
      try {
        const jsonMatch = text.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0])
          return {
            diagramType: parsed.diagram_type === 'none' ? undefined : parsed.diagram_type,
            uiElements: parsed.ui_elements && parsed.ui_elements.length > 0 ? parsed.ui_elements : undefined,
          }
        }
      } catch (parseError) {
        // Fallback: extract from text
        const diagramMatch = text.match(/diagram[_\s]*type[:\s]+(\w+)/i)
        const uiMatch = text.match(/ui[_\s]*elements[:\s]+\[(.*?)\]/i)
        
        return {
          diagramType: diagramMatch ? diagramMatch[1] : undefined,
          uiElements: uiMatch ? uiMatch[1].split(',').map(e => e.trim()) : undefined,
        }
      }

      return {}
    } catch (error: any) {
      console.error('[CaptionGenerator] Error analyzing vision:', error)
      return {}
    }
  }
}
