/**
 * OCR Integration Tests
 * Tests OCR fallback chain (Gemini → Tesseract → DeepSeek)
 */

import { OCRService } from '@/lib/rag/OCRService'

// Mock dependencies
jest.mock('@google/generative-ai')
jest.mock('tesseract.js')

describe('OCRService Integration', () => {
  let ocrService: OCRService

  beforeEach(() => {
    ocrService = new OCRService()
  })

  describe('extractText', () => {
    it('should use Gemini Vision as primary OCR provider', async () => {
      const mockImageBuffer = Buffer.from('mock image data')
      const mimeType = 'image/png'

      // Mock Gemini API
      const { GoogleGenerativeAI } = require('@google/generative-ai')
      const mockModel = {
        generateContent: jest.fn().mockResolvedValue({
          response: {
            text: jest.fn().mockReturnValue('Extracted text from Gemini Vision'),
          },
        }),
      }
      GoogleGenerativeAI.mockImplementation(() => ({
        getGenerativeModel: jest.fn().mockReturnValue(mockModel),
      }))

      process.env.GEMINI_API_KEY = 'test-key'

      const result = await ocrService.extractText(mockImageBuffer, mimeType)

      expect(result.provider).toBe('gemini')
      expect(result.text).toContain('Extracted text')
      expect(result.confidence).toBeGreaterThan(0)
    })

    it('should fallback to Tesseract if Gemini fails', async () => {
      const mockImageBuffer = Buffer.from('mock image data')
      const mimeType = 'image/png'

      // Mock Gemini to fail
      const { GoogleGenerativeAI } = require('@google/generative-ai')
      GoogleGenerativeAI.mockImplementation(() => {
        throw new Error('Gemini API error')
      })

      // Mock Tesseract
      const { createWorker } = require('tesseract.js')
      const mockWorker = {
        recognize: jest.fn().mockResolvedValue({
          data: {
            text: 'Extracted text from Tesseract',
            confidence: 85,
          },
        }),
        terminate: jest.fn().mockResolvedValue(undefined),
      }
      createWorker.mockResolvedValue(mockWorker)

      process.env.TESSERACT_ENABLED = 'true'

      const result = await ocrService.extractText(mockImageBuffer, mimeType)

      expect(result.provider).toBe('tesseract')
      expect(result.text).toContain('Extracted text')
      expect(result.confidence).toBeLessThanOrEqual(1)
    })

    it('should fallback to DeepSeek if both Gemini and Tesseract fail', async () => {
      const mockImageBuffer = Buffer.from('mock image data')
      const mimeType = 'image/png'

      // Mock Gemini to fail
      const { GoogleGenerativeAI } = require('@google/generative-ai')
      GoogleGenerativeAI.mockImplementation(() => {
        throw new Error('Gemini API error')
      })

      // Mock Tesseract to fail
      const { createWorker } = require('tesseract.js')
      createWorker.mockRejectedValue(new Error('Tesseract error'))

      // Mock DeepSeek API
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          choices: [{
            message: {
              content: 'Extracted text from DeepSeek',
            },
          }],
        }),
      })

      process.env.DEEPSEEK_API_KEY = 'test-key'

      const result = await ocrService.extractText(mockImageBuffer, mimeType)

      expect(result.provider).toBe('deepseek')
      expect(result.text).toContain('Extracted text')
    })

    it('should extract tables from OCR text', async () => {
      const mockImageBuffer = Buffer.from('mock image with table')
      const mimeType = 'image/png'

      // Mock Gemini to return text with markdown table
      const { GoogleGenerativeAI } = require('@google/generative-ai')
      const mockModel = {
        generateContent: jest.fn().mockResolvedValue({
          response: {
            text: jest.fn().mockReturnValue(`
              Some text before table
              | Header 1 | Header 2 |
              | --- | --- |
              | Value 1 | Value 2 |
              | Value 3 | Value 4 |
              Some text after table
            `),
          },
        }),
      }
      GoogleGenerativeAI.mockImplementation(() => ({
        getGenerativeModel: jest.fn().mockReturnValue(mockModel),
      }))

      process.env.GEMINI_API_KEY = 'test-key'

      const result = await ocrService.extractText(mockImageBuffer, mimeType)

      expect(result.tables).toBeDefined()
      expect(result.tables?.length).toBeGreaterThan(0)
      if (result.tables && result.tables.length > 0) {
        expect(result.tables[0].rows).toBeGreaterThan(1)
        expect(result.tables[0].columns).toBeGreaterThan(1)
      }
    })
  })
})
