/**
 * KRE Image Processor
 * Wraps lib/rag/ImageProcessor and lib/rag/CaptionGenerator for enhanced vision analysis
 * General domain only - maintains strict isolation
 */

import { ImageProcessor } from '@/lib/rag/ImageProcessor'
import { CaptionGenerator } from '@/lib/rag/CaptionGenerator'
import { OCRService } from '@/lib/rag/OCRService'

export interface KREImageProcessingResult {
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
  visionAnalysis: {
    diagramType?: string
    uiElements?: string[]
    errorType?: string
  }
  searchableText: string // Combined OCR + caption for searchability
}

export class KREImageProcessor {
  private imageProcessor: ImageProcessor
  private captionGenerator: CaptionGenerator
  private ocrService: OCRService

  constructor() {
    this.imageProcessor = new ImageProcessor()
    this.captionGenerator = new CaptionGenerator()
    this.ocrService = new OCRService()
  }

  /**
   * Process image with enhanced vision analysis
   * Combines OCR, captioning, and vision analysis for comprehensive image understanding
   */
  async processImage(
    imageBuffer: Buffer,
    mimeType: string = 'image/png'
  ): Promise<KREImageProcessingResult> {
    try {
      // Use existing ImageProcessor for base processing
      const baseResult = await this.imageProcessor.processImage(imageBuffer, mimeType)

      // Enhance with additional vision analysis
      const imageBase64 = imageBuffer.toString('base64')
      const enhancedVision = await this.captionGenerator.analyzeVision(imageBase64, mimeType)

      // Combine OCR text and caption for searchable text
      const searchableText = [
        baseResult.extractedText,
        baseResult.caption,
        baseResult.diagramType ? `Diagram type: ${baseResult.diagramType}` : '',
        baseResult.uiElements ? `UI elements: ${baseResult.uiElements.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join(' ')

      return {
        extractedText: baseResult.extractedText,
        caption: baseResult.caption,
        tags: baseResult.tags,
        ocrConfidence: baseResult.ocrConfidence,
        tables: baseResult.tables,
        diagramType: baseResult.diagramType || enhancedVision.diagramType,
        uiElements: baseResult.uiElements || enhancedVision.uiElements,
        visionAnalysis: {
          diagramType: enhancedVision.diagramType,
          uiElements: enhancedVision.uiElements,
        },
        searchableText,
      }
    } catch (error: any) {
      console.error('[KREImageProcessor] Error processing image:', error)
      throw new Error(`Failed to process image: ${error.message}`)
    }
  }

  /**
   * Process image for search indexing
   * Extracts searchable text from image (OCR + caption)
   */
  async extractSearchableText(
    imageBuffer: Buffer,
    mimeType: string = 'image/png'
  ): Promise<string> {
    try {
      const result = await this.processImage(imageBuffer, mimeType)
      return result.searchableText
    } catch (error: any) {
      console.error('[KREImageProcessor] Error extracting searchable text:', error)
      return ''
    }
  }

  /**
   * Analyze image for diagram/UI detection
   * Quick analysis without full processing
   */
  async analyzeImageType(
    imageBuffer: Buffer,
    mimeType: string = 'image/png'
  ): Promise<{
    diagramType?: string
    uiElements?: string[]
    isDiagram: boolean
    isUIScreenshot: boolean
  }> {
    try {
      const imageBase64 = imageBuffer.toString('base64')
      const visionAnalysis = await this.captionGenerator.analyzeVision(imageBase64, mimeType)

      return {
        diagramType: visionAnalysis.diagramType,
        uiElements: visionAnalysis.uiElements,
        isDiagram: !!visionAnalysis.diagramType,
        isUIScreenshot: !!(visionAnalysis.uiElements && visionAnalysis.uiElements.length > 0),
      }
    } catch (error: any) {
      console.error('[KREImageProcessor] Error analyzing image type:', error)
      return {
        isDiagram: false,
        isUIScreenshot: false,
      }
    }
  }

  /**
   * Validate image file
   */
  static validateImage(file: { size: number; type: string }): { valid: boolean; error?: string } {
    return ImageProcessor.validateImage(file)
  }
}
