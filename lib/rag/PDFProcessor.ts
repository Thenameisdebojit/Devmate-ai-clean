import { CaptionGenerator } from './CaptionGenerator'

/** Lazy load pdf-parse (no default export in some builds); use when processing PDFs. */
async function getPdfParse(): Promise<(buffer: Buffer) => Promise<{ text: string; numpages: number }>> {
  const mod = await import('pdf-parse')
  const fn = (mod as any).default ?? mod
  return typeof fn === 'function' ? fn : fn.default
}

/**
 * Processes PDFs: extract text and generate summary caption
 */
export class PDFProcessor {
  private captionGenerator: CaptionGenerator

  constructor() {
    this.captionGenerator = new CaptionGenerator()
  }

  /**
   * Process a PDF: extract text, detect tables, and generate summary
   */
  async processPDF(pdfBuffer: Buffer): Promise<{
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
  }> {
    try {
      // Extract text from PDF (lazy load pdf-parse for Next.js compatibility)
      const pdfParse = await getPdfParse()
      const pdfData = await pdfParse(pdfBuffer)
      let extractedText = pdfData.text
      const pageCount = pdfData.numpages

      console.log(`[PDFProcessor] Extracted ${extractedText.length} characters from PDF (${pageCount} pages)`)

      // Detect and extract tables
      const tables = this.extractTablesFromPDF(extractedText, pageCount)
      const tableCount = tables.length
      if (tableCount > 0) {
        console.log(`[PDFProcessor] Detected ${tableCount} table(s) in PDF`)
      }

      // If no text extracted, might be scanned PDF - log warning
      if (extractedText.trim().length < 100) {
        const warningMsg = `PDF has low text content (${extractedText.trim().length} characters). This may be a scanned PDF. OCR would be needed for full text extraction.`
        console.warn(`[PDFProcessor] ${warningMsg}`)
        // Still proceed with what we have, but the caption generation will help
      }

      // Validate we have some content
      if (!extractedText.trim() && pageCount > 0) {
        console.error(`[PDFProcessor] PDF has ${pageCount} pages but no extractable text. This is likely a scanned/image-based PDF.`)
        // Generate a basic caption indicating it's a scanned PDF
        extractedText = `[Scanned PDF with ${pageCount} page(s) - OCR required for text extraction]`
      }

      // Generate a summary caption from the extracted text
      const textPreview = extractedText.substring(0, 1000)
      let caption: string
      let tags: string[]
      
      try {
        caption = await this.generateTextCaption(textPreview)
        tags = await this.generateTagsFromText(textPreview)
      } catch (captionError: any) {
        console.warn(`[PDFProcessor] Failed to generate caption/tags: ${captionError.message}`)
        // Fallback captions
        caption = extractedText.length > 0 
          ? `PDF document with ${pageCount} page(s)${tableCount > 0 ? ` and ${tableCount} table(s)` : ''}`
          : `Scanned PDF document with ${pageCount} page(s)`
        tags = ['pdf', `pages-${pageCount}`]
      }

      return {
        extractedText,
        caption,
        tags,
        pageCount,
        tableCount,
        tables: tables.length > 0 ? tables : undefined,
      }
    } catch (error: any) {
      console.error('[PDFProcessor] Error processing PDF:', error)
      throw new Error(`Failed to process PDF: ${error.message}`)
    }
  }

  /**
   * Extract tables from PDF text
   */
  private extractTablesFromPDF(
    text: string,
    pageCount: number
  ): Array<{ markdown: string; rows: number; columns: number; page: number }> {
    const tables: Array<{ markdown: string; rows: number; columns: number; page: number }> = []

    // Split text by pages (simple heuristic - look for page markers)
    const pages = text.split(/\n\s*Page\s+\d+\s*\n/i)
    
    for (let pageNum = 0; pageNum < Math.min(pages.length, pageCount); pageNum++) {
      const pageText = pages[pageNum]
      
      // Look for table-like structures (multiple rows with consistent column separators)
      const lines = pageText.split('\n')
      let currentTable: string[] = []
      let maxColumns = 0

      for (const line of lines) {
        // Check if line looks like table row
        const parts = line.split(/\s{2,}|\t/).filter(p => p.trim().length > 0)
        if (parts.length >= 2) {
          currentTable.push(line)
          maxColumns = Math.max(maxColumns, parts.length)
        } else if (currentTable.length >= 2) {
          // Convert to Markdown table
          const markdown = this.convertToMarkdownTable(currentTable, maxColumns)
          if (markdown) {
            tables.push({
              markdown,
              rows: currentTable.length,
              columns: maxColumns,
              page: pageNum + 1,
            })
          }
          currentTable = []
          maxColumns = 0
        } else {
          currentTable = []
          maxColumns = 0
        }
      }

      // Handle table at end of page
      if (currentTable.length >= 2) {
        const markdown = this.convertToMarkdownTable(currentTable, maxColumns)
        if (markdown) {
          tables.push({
            markdown,
            rows: currentTable.length,
            columns: maxColumns,
            page: pageNum + 1,
          })
        }
      }
    }

    return tables
  }

  /**
   * Convert text lines to Markdown table
   */
  private convertToMarkdownTable(lines: string[], maxColumns: number): string | null {
    if (lines.length < 2) return null

    const rows: string[][] = []
    for (const line of lines) {
      const parts = line.split(/\s{2,}|\t/).filter(p => p.trim())
      if (parts.length >= 2) {
        while (parts.length < maxColumns) {
          parts.push('')
        }
        rows.push(parts.slice(0, maxColumns).map(p => p.trim()))
      }
    }

    if (rows.length < 2) return null

    let markdown = '| ' + rows[0].join(' | ') + ' |\n'
    markdown += '| ' + rows[0].map(() => '---').join(' | ') + ' |\n'
    for (let i = 1; i < rows.length; i++) {
      markdown += '| ' + rows[i].join(' | ') + ' |\n'
    }

    return markdown
  }

  /**
   * Generate a caption/summary from text content
   */
  private async generateTextCaption(text: string): Promise<string> {
    try {
      const { GoogleGenerativeAI } = await import('@google/generative-ai')
      const apiKey = process.env.GEMINI_API_KEY
      if (!apiKey) {
        throw new Error('GEMINI_API_KEY is not configured')
      }

      const genAI = new GoogleGenerativeAI(apiKey)
      const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' })

      const prompt = `Summarize the following document content in 2-3 sentences. Focus on the main topic, purpose, and key information:

${text}

Provide a concise summary:`

      const result = await model.generateContent(prompt)
      const response = await result.response
      return response.text().trim()
    } catch (error: any) {
      console.error('[PDFProcessor] Error generating caption:', error)
      // Fallback: use first 200 characters
      return text.substring(0, 200) + (text.length > 200 ? '...' : '')
    }
  }

  /**
   * Generate tags from text content
   */
  private async generateTagsFromText(text: string): Promise<string[]> {
    try {
      const { GoogleGenerativeAI } = await import('@google/generative-ai')
      const apiKey = process.env.GEMINI_API_KEY
      if (!apiKey) {
        return []
      }

      const genAI = new GoogleGenerativeAI(apiKey)
      const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' })

      const prompt = `Analyze this document text and provide 3-5 relevant tags (single words or short phrases) that describe its content, separated by commas:

${text.substring(0, 500)}

Return only the tags, comma-separated, no other text.`

      const result = await model.generateContent(prompt)
      const response = await result.response
      const tagsText = response.text().trim()

      return tagsText.split(',').map(tag => tag.trim()).filter(tag => tag.length > 0)
    } catch (error: any) {
      console.error('[PDFProcessor] Error generating tags:', error)
      return []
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
