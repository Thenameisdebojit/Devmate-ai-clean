import { CaptionGenerator } from './CaptionGenerator'
import { OCRService } from './OCRService'

/**
 * Processes images: Advanced OCR, vision analysis, and captioning
 */
export class ImageProcessor {
  private captionGenerator: CaptionGenerator
  private ocrService: OCRService

  constructor() {
    this.captionGenerator = new CaptionGenerator()
    this.ocrService = new OCRService()
  }

  /**
   * Process an image: extract text (OCR), analyze vision, and generate caption
   */
  async processImage(
    imageBuffer: Buffer,
    mimeType: string = 'image/png'
  ): Promise<{
    extractedText: string
    caption: string
    tags: string[]
    ocrConfidence?: number
    tables?: Array<{
      markdown: string
      rows: number
      columns: number
    }>
    diagramType?: string
    uiElements?: string[]
  }> {
    try {
      // Convert buffer to base64
      const imageBase64 = imageBuffer.toString('base64')

      // Run OCR, captioning, and vision analysis in parallel
      const [ocrResult, caption, tags, visionAnalysis] = await Promise.all([
        this.ocrService.extractText(imageBuffer, mimeType),
        this.captionGenerator.generateCaption(imageBase64, mimeType),
        this.captionGenerator.generateTags(imageBase64, mimeType),
        this.captionGenerator.analyzeVision(imageBase64, mimeType),
      ])

      // Combine OCR text with caption (caption may have additional context)
      const extractedText = ocrResult.text || caption

      return {
        extractedText,
        caption,
        tags,
        ocrConfidence: ocrResult.confidence,
        tables: ocrResult.tables,
        diagramType: visionAnalysis.diagramType,
        uiElements: visionAnalysis.uiElements,
      }
    } catch (error: any) {
      console.error('[ImageProcessor] Error processing image:', error)
      throw new Error(`Failed to process image: ${error.message}`)
    }
  }

  /**
   * Validate image file
   */
  static validateImage(file: { size: number; type: string }): { valid: boolean; error?: string } {
    const maxSize = 10 * 1024 * 1024 // 10MB
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp']

    if (file.size > maxSize) {
      return { valid: false, error: 'Image size exceeds 10MB limit' }
    }

    if (!allowedTypes.includes(file.type)) {
      return { valid: false, error: `Unsupported image type: ${file.type}` }
    }

    return { valid: true }
  }
}
