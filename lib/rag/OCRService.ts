/**
 * Advanced OCR Service
 * Supports multiple OCR providers with fallback chain
 */

export interface OCRResult {
  text: string
  confidence: number
  provider: 'gemini' | 'tesseract' | 'deepseek'
  tables?: Array<{
    markdown: string
    rows: number
    columns: number
  }>
}

export class OCRService {
  /**
   * Extract text from image using best available OCR
   */
  async extractText(
    imageBuffer: Buffer,
    mimeType: string = 'image/png'
  ): Promise<OCRResult> {
    // Try providers in order: Gemini Vision → Tesseract → DeepSeek
    try {
      return await this.extractWithGemini(imageBuffer, mimeType)
    } catch (geminiError: any) {
      console.warn('[OCRService] Gemini OCR failed, trying Tesseract:', geminiError.message)
      
      try {
        return await this.extractWithTesseract(imageBuffer, mimeType)
      } catch (tesseractError: any) {
        console.warn('[OCRService] Tesseract OCR failed, trying DeepSeek:', tesseractError.message)
        
        try {
          return await this.extractWithDeepSeek(imageBuffer, mimeType)
        } catch (deepseekError: any) {
          console.error('[OCRService] All OCR providers failed')
          throw new Error(`OCR failed: ${deepseekError.message}`)
        }
      }
    }
  }

  /**
   * Extract text using Gemini Vision (primary)
   */
  private async extractWithGemini(
    imageBuffer: Buffer,
    mimeType: string
  ): Promise<OCRResult> {
    const { GoogleGenerativeAI } = await import('@google/generative-ai')
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY not configured')
    }

    const genAI = new GoogleGenerativeAI(apiKey)
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' })
    const imageBase64 = imageBuffer.toString('base64')

    const prompt = `Extract ALL text from this image. Include:
- All visible text (exact text, preserve formatting)
- Handwritten text if any
- Numbers, codes, labels
- Table data (format as Markdown table if detected)

Return the extracted text exactly as it appears. If there are tables, format them as Markdown tables.`

    const imagePart = {
      inlineData: {
        data: imageBase64,
        mimeType,
      },
    }

    const result = await model.generateContent([prompt, imagePart])
    const response = await result.response
    const text = response.text().trim()

    // Extract tables from response
    const tables = this.extractTablesFromText(text)

    return {
      text,
      confidence: 0.9, // Gemini Vision is generally high confidence
      provider: 'gemini',
      tables: tables.length > 0 ? tables : undefined,
    }
  }

  /**
   * Extract text using Tesseract.js (fallback)
   */
  private async extractWithTesseract(
    imageBuffer: Buffer,
    mimeType: string
  ): Promise<OCRResult> {
    const tesseractEnabled = process.env.TESSERACT_ENABLED !== 'false'
    if (!tesseractEnabled) {
      throw new Error('Tesseract not enabled')
    }

    try {
      // Dynamic import to avoid errors if tesseract not installed
      const { createWorker } = await import('tesseract.js')
      const worker = await createWorker('eng')
      
      try {
        const { data } = await worker.recognize(imageBuffer)
        await worker.terminate()

        const text = data.text.trim()
        const confidence = data.confidence / 100 // Normalize to 0-1

        // Extract tables
        const tables = this.extractTablesFromText(text)

        return {
          text,
          confidence,
          provider: 'tesseract',
          tables: tables.length > 0 ? tables : undefined,
        }
      } catch (error: any) {
        await worker.terminate()
        throw error
      }
    } catch (error: any) {
      if (error.message?.includes('Cannot find module')) {
        throw new Error('Tesseract.js not installed. Run: npm install tesseract.js')
      }
      throw error
    }
  }

  /**
   * Extract text using DeepSeek OCR API (optional)
   */
  private async extractWithDeepSeek(
    imageBuffer: Buffer,
    mimeType: string
  ): Promise<OCRResult> {
    const apiKey = process.env.DEEPSEEK_API_KEY
    if (!apiKey) {
      throw new Error('DEEPSEEK_API_KEY not configured')
    }

    const imageBase64 = imageBuffer.toString('base64')
    const dataUrl = `data:${mimeType};base64,${imageBase64}`

    const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Extract all text from this image. Include exact text, numbers, and format tables as Markdown if detected.',
              },
              {
                type: 'image_url',
                image_url: { url: dataUrl },
              },
            ],
          },
        ],
      }),
    })

    if (!response.ok) {
      throw new Error(`DeepSeek API error: ${response.status}`)
    }

    const data = await response.json()
    const text = data.choices[0]?.message?.content || ''

    const tables = this.extractTablesFromText(text)

    return {
      text,
      confidence: 0.85, // Estimated confidence
      provider: 'deepseek',
      tables: tables.length > 0 ? tables : undefined,
    }
  }

  /**
   * Extract tables from text and convert to Markdown
   */
  private extractTablesFromText(text: string): Array<{
    markdown: string
    rows: number
    columns: number
  }> {
    const tables: Array<{ markdown: string; rows: number; columns: number }> = []

    // Look for Markdown tables in the text
    const markdownTableRegex = /(\|.+\|[\r\n]+(?:\|[\s\-\|:]+\|[\r\n]+)?(?:\|.+\|[\r\n]+)+)/g
    const matches = text.match(markdownTableRegex)

    if (matches) {
      for (const match of matches) {
        const lines = match.trim().split('\n').filter(line => line.trim().startsWith('|'))
        const rows = lines.length
        const columns = lines[0]?.split('|').filter(c => c.trim()).length || 0

        if (rows > 1 && columns > 1) {
          tables.push({
            markdown: match.trim(),
            rows,
            columns,
          })
        }
      }
    }

    // Also try to detect table-like structures in plain text
    // (This is a simple heuristic - could be enhanced)
    const lines = text.split('\n')
    let currentTable: string[] = []
    let maxColumns = 0

    for (const line of lines) {
      // Check if line looks like table row (multiple values separated by spaces/tabs)
      const parts = line.split(/\s{2,}|\t/).filter(p => p.trim().length > 0)
      if (parts.length >= 2) {
        currentTable.push(line)
        maxColumns = Math.max(maxColumns, parts.length)
      } else if (currentTable.length >= 2) {
        // Convert accumulated lines to Markdown table
        const markdown = this.convertTextToMarkdownTable(currentTable, maxColumns)
        if (markdown) {
          tables.push({
            markdown,
            rows: currentTable.length,
            columns: maxColumns,
          })
        }
        currentTable = []
        maxColumns = 0
      } else {
        currentTable = []
        maxColumns = 0
      }
    }

    // Handle table at end of text
    if (currentTable.length >= 2) {
      const markdown = this.convertTextToMarkdownTable(currentTable, maxColumns)
      if (markdown) {
        tables.push({
          markdown,
          rows: currentTable.length,
          columns: maxColumns,
        })
      }
    }

    return tables
  }

  /**
   * Convert plain text table to Markdown
   */
  private convertTextToMarkdownTable(
    lines: string[],
    maxColumns: number
  ): string | null {
    if (lines.length < 2) return null

    const rows: string[][] = []
    for (const line of lines) {
      const parts = line.split(/\s{2,}|\t/).filter(p => p.trim())
      if (parts.length >= 2) {
        // Pad to maxColumns
        while (parts.length < maxColumns) {
          parts.push('')
        }
        rows.push(parts.slice(0, maxColumns))
      }
    }

    if (rows.length < 2) return null

    // Build Markdown table
    let markdown = '| ' + rows[0].join(' | ') + ' |\n'
    markdown += '| ' + rows[0].map(() => '---').join(' | ') + ' |\n'
    for (let i = 1; i < rows.length; i++) {
      markdown += '| ' + rows[i].join(' | ') + ' |\n'
    }

    return markdown
  }
}
