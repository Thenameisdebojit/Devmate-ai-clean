/**
 * KRE PDF Processor Tests
 * Tests OCR integration for scanned PDFs
 */

import { KREPDFProcessor } from '@/lib/kre/multimodal/KREPDFProcessor'
import { OCRService } from '@/lib/rag/OCRService'

// Mock dependencies
jest.mock('@/lib/rag/PDFProcessor')
jest.mock('@/lib/rag/OCRService')
jest.mock('pdf-parse')

describe('KREPDFProcessor', () => {
  let processor: KREPDFProcessor
  let mockOCRService: jest.Mocked<OCRService>

  beforeEach(() => {
    processor = new KREPDFProcessor()
    mockOCRService = {
      extractText: jest.fn(),
    } as any
  })

  describe('processPDF', () => {
    it('should process PDF with sufficient text content', async () => {
      const mockPdfBuffer = Buffer.from('mock pdf content')
      
      // Mock PDFProcessor to return text with > 100 characters
      const mockPDFProcessor = require('@/lib/rag/PDFProcessor').PDFProcessor
      jest.spyOn(mockPDFProcessor.prototype, 'processPDF').mockResolvedValue({
        extractedText: 'This is a long text content that exceeds 100 characters and should be processed normally without OCR.',
        caption: 'Test PDF',
        tags: ['test'],
        pageCount: 1,
        tableCount: 0,
      })

      const result = await processor.processPDF(mockPdfBuffer)

      expect(result.extractedText.length).toBeGreaterThan(100)
      expect(result.ocrUsed).toBe(false)
      expect(result.pageCount).toBe(1)
    })

    it('should attempt OCR for scanned PDFs with low text content', async () => {
      const mockPdfBuffer = Buffer.from('mock scanned pdf')
      
      // Mock PDFProcessor to return low text content (< 100 chars)
      const mockPDFProcessor = require('@/lib/rag/PDFProcessor').PDFProcessor
      jest.spyOn(mockPDFProcessor.prototype, 'processPDF').mockResolvedValue({
        extractedText: 'abc', // Low text content
        caption: 'Scanned PDF',
        tags: ['scanned'],
        pageCount: 1,
        tableCount: 0,
      })

      // Mock pdf-parse to return minimal text
      const pdfParse = require('pdf-parse')
      pdfParse.mockResolvedValue({
        text: '',
        numpages: 1,
      })

      const result = await processor.processPDF(mockPdfBuffer)

      // Should detect low text and attempt OCR processing
      expect(result.extractedText).toContain('Scanned PDF')
      expect(result.pageCount).toBe(1)
    })

    it('should validate PDF file size and type', () => {
      const validFile = { size: 10 * 1024 * 1024, type: 'application/pdf' } // 10MB
      const invalidSize = { size: 60 * 1024 * 1024, type: 'application/pdf' } // 60MB
      const invalidType = { size: 10 * 1024 * 1024, type: 'application/zip' }

      expect(KREPDFProcessor.validatePDF(validFile).valid).toBe(true)
      expect(KREPDFProcessor.validatePDF(invalidSize).valid).toBe(false)
      expect(KREPDFProcessor.validatePDF(invalidType).valid).toBe(false)
    })
  })
})
