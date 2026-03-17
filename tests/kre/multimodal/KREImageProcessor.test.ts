/**
 * KRE Image Processor Tests
 * Tests Vision AI integration for image analysis
 */

import { KREImageProcessor } from '@/lib/kre/multimodal/KREImageProcessor'
import { ImageProcessor } from '@/lib/rag/ImageProcessor'
import { CaptionGenerator } from '@/lib/rag/CaptionGenerator'

// Mock dependencies
jest.mock('@/lib/rag/ImageProcessor')
jest.mock('@/lib/rag/CaptionGenerator')

describe('KREImageProcessor', () => {
  let processor: KREImageProcessor
  let mockImageProcessor: jest.Mocked<ImageProcessor>
  let mockCaptionGenerator: jest.Mocked<CaptionGenerator>

  beforeEach(() => {
    processor = new KREImageProcessor()
    mockImageProcessor = {
      processImage: jest.fn(),
    } as any
    mockCaptionGenerator = {
      analyzeVision: jest.fn(),
    } as any
  })

  describe('processImage', () => {
    it('should process image with enhanced vision analysis', async () => {
      const mockImageBuffer = Buffer.from('mock image data')
      const mimeType = 'image/png'

      // Mock ImageProcessor
      const mockImageProcessor = require('@/lib/rag/ImageProcessor').ImageProcessor
      jest.spyOn(mockImageProcessor.prototype, 'processImage').mockResolvedValue({
        extractedText: 'Sample text from image',
        caption: 'Test image caption',
        tags: ['test', 'image'],
        ocrConfidence: 0.9,
        diagramType: 'flowchart',
        uiElements: ['button', 'form'],
      })

      // Mock CaptionGenerator
      const mockCaptionGenerator = require('@/lib/rag/CaptionGenerator').CaptionGenerator
      jest.spyOn(mockCaptionGenerator.prototype, 'analyzeVision').mockResolvedValue({
        diagramType: 'flowchart',
        uiElements: ['button', 'form'],
      })

      const result = await processor.processImage(mockImageBuffer, mimeType)

      expect(result.extractedText).toBe('Sample text from image')
      expect(result.caption).toBe('Test image caption')
      expect(result.diagramType).toBe('flowchart')
      expect(result.uiElements).toEqual(['button', 'form'])
      expect(result.searchableText).toContain('Sample text from image')
      expect(result.searchableText).toContain('flowchart')
    })

    it('should extract searchable text from image', async () => {
      const mockImageBuffer = Buffer.from('mock image data')
      const mimeType = 'image/png'

      // Mock ImageProcessor
      const mockImageProcessor = require('@/lib/rag/ImageProcessor').ImageProcessor
      jest.spyOn(mockImageProcessor.prototype, 'processImage').mockResolvedValue({
        extractedText: 'OCR text',
        caption: 'Image caption',
        tags: ['test'],
        diagramType: 'diagram',
      })

      // Mock CaptionGenerator
      const mockCaptionGenerator = require('@/lib/rag/CaptionGenerator').CaptionGenerator
      jest.spyOn(mockCaptionGenerator.prototype, 'analyzeVision').mockResolvedValue({
        diagramType: 'diagram',
      })

      const searchableText = await processor.extractSearchableText(mockImageBuffer, mimeType)

      expect(searchableText).toContain('OCR text')
      expect(searchableText).toContain('Image caption')
    })

    it('should analyze image type (diagram, UI screenshot)', async () => {
      const mockImageBuffer = Buffer.from('mock image data')
      const mimeType = 'image/png'

      // Mock CaptionGenerator
      const mockCaptionGenerator = require('@/lib/rag/CaptionGenerator').CaptionGenerator
      jest.spyOn(mockCaptionGenerator.prototype, 'analyzeVision').mockResolvedValue({
        diagramType: 'flowchart',
        uiElements: ['button', 'form'],
      })

      const analysis = await processor.analyzeImageType(mockImageBuffer, mimeType)

      expect(analysis.diagramType).toBe('flowchart')
      expect(analysis.uiElements).toEqual(['button', 'form'])
      expect(analysis.isDiagram).toBe(true)
      expect(analysis.isUIScreenshot).toBe(true)
    })

    it('should validate image file size and type', () => {
      const validFile = { size: 5 * 1024 * 1024, type: 'image/png' } // 5MB
      const invalidSize = { size: 15 * 1024 * 1024, type: 'image/png' } // 15MB
      const invalidType = { size: 5 * 1024 * 1024, type: 'application/pdf' }

      expect(KREImageProcessor.validateImage(validFile).valid).toBe(true)
      expect(KREImageProcessor.validateImage(invalidSize).valid).toBe(false)
      expect(KREImageProcessor.validateImage(invalidType).valid).toBe(false)
    })
  })
})
