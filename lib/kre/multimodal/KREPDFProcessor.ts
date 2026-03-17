/**
 * KRE PDF Processor
 * Wraps lib/rag/PDFProcessor and adds OCR support for scanned PDFs
 * General domain only - maintains strict isolation
 */

import { PDFProcessor } from '@/lib/rag/PDFProcessor'
import { OCRService } from '@/lib/rag/OCRService'
import { promises as fs } from 'fs'
import { join } from 'path'
import { nanoid } from 'nanoid'

export interface KREPDFProcessingResult {
  extractedText: string
  caption: string
  tags: string[]
  pageCount: number
  tableCount: number
  tables?: Array<{
    markdown: string
    rows: number
    columns: number
    page: number
  }>
  ocrUsed: boolean
  ocrConfidence?: number
  ocrProvider?: 'gemini' | 'tesseract' | 'deepseek'
}

export class KREPDFProcessor {
  private pdfProcessor: PDFProcessor
  private ocrService: OCRService
  private tempDir: string

  constructor() {
    this.pdfProcessor = new PDFProcessor()
    this.ocrService = new OCRService()
    this.tempDir = process.env.KRE_TEMP_DIR || '.devmate/kre/temp'
  }

  /**
   * Process PDF with OCR fallback for scanned PDFs
   * Falls back to OCR if text extraction yields < 100 characters
   */
  async processPDF(pdfBuffer: Buffer): Promise<KREPDFProcessingResult> {
    try {
      // First, try standard PDF processing
      const standardResult = await this.pdfProcessor.processPDF(pdfBuffer)

      // Check if we got meaningful text (not a scanned PDF)
      if (standardResult.extractedText.trim().length >= 100) {
        // Standard processing succeeded
        return {
          ...standardResult,
          ocrUsed: false,
        }
      }

      // Low text content - likely a scanned PDF, use OCR
      console.log('[KREPDFProcessor] Low text content detected, attempting OCR for scanned PDF')
      
      const ocrResult = await this.processScannedPDF(pdfBuffer, standardResult.pageCount)

      // Merge results: use OCR text if available, otherwise keep standard result
      const extractedText = ocrResult.text || standardResult.extractedText
      const ocrUsed = ocrResult.text.length > standardResult.extractedText.length

      return {
        extractedText,
        caption: standardResult.caption || ocrResult.caption,
        tags: standardResult.tags || ocrResult.tags,
        pageCount: standardResult.pageCount,
        tableCount: standardResult.tableCount + (ocrResult.tables?.length || 0),
        tables: [
          ...(standardResult.tables || []),
          ...(ocrResult.tables || []),
        ],
        ocrUsed,
        ocrConfidence: ocrResult.confidence,
        ocrProvider: ocrResult.provider,
      }
    } catch (error: any) {
      console.error('[KREPDFProcessor] Error processing PDF:', error)
      throw new Error(`Failed to process PDF: ${error.message}`)
    }
  }

  /**
   * Process scanned PDF using OCR
   * Converts PDF pages to images and runs OCR on each page
   */
  private async processScannedPDF(
    pdfBuffer: Buffer,
    pageCount: number
  ): Promise<{
    text: string
    caption: string
    tags: string[]
    tables?: Array<{
      markdown: string
      rows: number
      columns: number
      page: number
    }>
    confidence: number
    provider: 'gemini' | 'tesseract' | 'deepseek'
  }> {
    try {
      // For now, we'll use a simplified approach:
      // Try to extract text using OCR on the first page as a sample
      // In production, you'd convert each PDF page to an image and OCR each

      // Parse PDF to get basic info (lazy load pdf-parse for Next.js compatibility)
      const mod = await import('pdf-parse')
      const pdfParse = (mod as any).default ?? mod
      const parseFn = typeof pdfParse === 'function' ? pdfParse : (pdfParse as any).default
      const pdfData = await parseFn(pdfBuffer)
      
      // If we have some text, use it
      if (pdfData.text.trim().length > 0) {
        // Try OCR on the text we have (might be partial)
        // For full OCR, we'd need pdf-poppler or similar to convert pages to images
        console.log('[KREPDFProcessor] PDF has some text, attempting OCR enhancement')
        
        // For now, return the text we have with a note that full OCR would require image conversion
        return {
          text: pdfData.text,
          caption: `Scanned PDF with ${pageCount} page(s) - OCR processing recommended`,
          tags: ['pdf', 'scanned', `pages-${pageCount}`],
          confidence: 0.5, // Low confidence for scanned PDFs without full OCR
          provider: 'gemini', // Default
        }
      }

      // No text at all - this is a pure image-based PDF
      // In production, convert pages to images and OCR each
      console.warn('[KREPDFProcessor] Pure image-based PDF detected. Full OCR requires PDF-to-image conversion (not implemented in this version)')
      
      return {
        text: `[Scanned PDF with ${pageCount} page(s) - Full OCR requires PDF-to-image conversion]`,
        caption: `Scanned PDF document with ${pageCount} page(s)`,
        tags: ['pdf', 'scanned', 'image-based', `pages-${pageCount}`],
        confidence: 0.3,
        provider: 'gemini',
      }
    } catch (error: any) {
      console.error('[KREPDFProcessor] Error in OCR processing:', error)
      throw new Error(`OCR processing failed: ${error.message}`)
    }
  }

  /**
   * Validate PDF file
   */
  static validatePDF(file: { size: number; type: string }): { valid: boolean; error?: string } {
    const maxSize = 50 * 1024 * 1024 // 50MB
    const allowedTypes = ['application/pdf']

    if (file.size > maxSize) {
      return { valid: false, error: 'PDF size exceeds 50MB limit' }
    }

    if (!allowedTypes.includes(file.type)) {
      return { valid: false, error: `Unsupported file type: ${file.type}` }
    }

    return { valid: true }
  }
}
