/**
 * Vision AI Integration Tests
 * Tests diagram detection, UI element extraction, and vision analysis
 */

import { CaptionGenerator } from '@/lib/rag/CaptionGenerator'

// Mock dependencies
jest.mock('@google/generative-ai')

describe('Vision AI Integration', () => {
  let captionGenerator: CaptionGenerator

  beforeEach(() => {
    captionGenerator = new CaptionGenerator()
  })

  describe('analyzeVision', () => {
    it('should detect diagram type (flowchart, ERD, etc.)', async () => {
      const mockImageBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
      const mimeType = 'image/png'

      // Mock Gemini API
      const { GoogleGenerativeAI } = require('@google/generative-ai')
      const mockModel = {
        generateContent: jest.fn().mockResolvedValue({
          response: {
            text: jest.fn().mockReturnValue(JSON.stringify({
              diagram_type: 'flowchart',
              ui_elements: [],
            })),
          },
        }),
      }
      GoogleGenerativeAI.mockImplementation(() => ({
        getGenerativeModel: jest.fn().mockReturnValue(mockModel),
      }))

      process.env.GEMINI_API_KEY = 'test-key'

      const result = await captionGenerator.analyzeVision(mockImageBase64, mimeType)

      expect(result.diagramType).toBe('flowchart')
    })

    it('should detect UI elements in screenshots', async () => {
      const mockImageBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
      const mimeType = 'image/png'

      // Mock Gemini API
      const { GoogleGenerativeAI } = require('@google/generative-ai')
      const mockModel = {
        generateContent: jest.fn().mockResolvedValue({
          response: {
            text: jest.fn().mockReturnValue(JSON.stringify({
              diagram_type: 'none',
              ui_elements: ['button', 'form', 'navigation', 'modal'],
            })),
          },
        }),
      }
      GoogleGenerativeAI.mockImplementation(() => ({
        getGenerativeModel: jest.fn().mockReturnValue(mockModel),
      }))

      process.env.GEMINI_API_KEY = 'test-key'

      const result = await captionGenerator.analyzeVision(mockImageBase64, mimeType)

      expect(result.uiElements).toEqual(['button', 'form', 'navigation', 'modal'])
      expect(result.diagramType).toBeUndefined()
    })

    it('should generate descriptive captions for images', async () => {
      const mockImageBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
      const mimeType = 'image/png'

      // Mock Gemini API
      const { GoogleGenerativeAI } = require('@google/generative-ai')
      const mockModel = {
        generateContent: jest.fn().mockResolvedValue({
          response: {
            text: jest.fn().mockReturnValue('A detailed description of the image content including objects, colors, and composition.'),
          },
        }),
      }
      GoogleGenerativeAI.mockImplementation(() => ({
        getGenerativeModel: jest.fn().mockReturnValue(mockModel),
      }))

      process.env.GEMINI_API_KEY = 'test-key'

      const caption = await captionGenerator.generateCaption(mockImageBase64, mimeType)

      expect(caption).toBeTruthy()
      expect(caption.length).toBeGreaterThan(0)
    })

    it('should generate tags for images', async () => {
      const mockImageBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
      const mimeType = 'image/png'

      // Mock Gemini API
      const { GoogleGenerativeAI } = require('@google/generative-ai')
      const mockModel = {
        generateContent: jest.fn().mockResolvedValue({
          response: {
            text: jest.fn().mockReturnValue('diagram, technical, architecture, flowchart'),
          },
        }),
      }
      GoogleGenerativeAI.mockImplementation(() => ({
        getGenerativeModel: jest.fn().mockReturnValue(mockModel),
      }))

      process.env.GEMINI_API_KEY = 'test-key'

      const tags = await captionGenerator.generateTags(mockImageBase64, mimeType)

      expect(tags).toBeInstanceOf(Array)
      expect(tags.length).toBeGreaterThan(0)
      expect(tags).toContain('diagram')
    })
  })
})
