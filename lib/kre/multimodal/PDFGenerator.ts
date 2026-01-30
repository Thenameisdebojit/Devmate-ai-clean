/**
 * PDF Generator
 * Generates PDF documents from GroundedAnswer
 */

import { GroundedAnswer } from '../generation/types'
import { PDFAnswer, TableOfContents } from './types'
import { PDFBuilder, PDFSection } from './PDFBuilder'
import { promises as fs } from 'fs'
import { join } from 'path'
import { nanoid } from 'nanoid'

export class PDFGenerator {
  private pdfBuilder: PDFBuilder
  private outputDir: string

  constructor() {
    this.pdfBuilder = new PDFBuilder()
    this.outputDir = process.env.KRE_PDF_OUTPUT_DIR || '.devmate/kre/pdfs'
  }

  /**
   * Generate PDF from grounded answer
   */
  async generate(
    groundedAnswer: GroundedAnswer,
    query: string
  ): Promise<PDFAnswer> {
    // Build document structure
    const { sections, toc, references } = this.pdfBuilder.buildStructure(
      groundedAnswer.answer,
      groundedAnswer.citations,
      query
    )

    // Generate PDF using a simple approach (text-based PDF)
    // For production, consider using pdfkit or similar library
    const pdfContent = this.generatePDFContent(sections, toc, references, query, groundedAnswer.confidence)

    // Save PDF file
    const filename = `answer_${nanoid()}.pdf`
    const filepath = join(process.cwd(), this.outputDir, filename)

    // Ensure directory exists
    await fs.mkdir(join(process.cwd(), this.outputDir), { recursive: true })

    // For now, save as text file (PDF generation library can be added later)
    // In production, use pdfkit or jspdf
    await fs.writeFile(filepath, pdfContent, 'utf-8')

    // Generate URL (relative to API)
    const url = `/api/kre/pdf/${filename}`

    const pageCount = this.pdfBuilder.estimatePageCount(groundedAnswer.answer)

    return {
      url,
      pageCount,
      toc,
      references,
      metadata: {
        title: `Answer: ${query.substring(0, 50)}${query.length > 50 ? '...' : ''}`,
        generatedAt: new Date(),
      },
    }
  }

  /**
   * Generate PDF content (text-based for now)
   * In production, use pdfkit or similar
   */
  private generatePDFContent(
    sections: PDFSection[],
    toc: TableOfContents,
    references: GroundedAnswer['citations'],
    query: string,
    confidence: number
  ): string {
    let content = ''

    // Title page
    content += `\n\n${'='.repeat(60)}\n`
    content += `ANSWER REPORT\n`
    content += `${'='.repeat(60)}\n\n`
    content += `Query: ${query}\n`
    content += `Generated: ${new Date().toLocaleString()}\n`
    content += `Confidence: ${Math.round(confidence * 100)}%\n\n`

    // Table of Contents
    content += `\n${'='.repeat(60)}\n`
    content += `TABLE OF CONTENTS\n`
    content += `${'='.repeat(60)}\n\n`
    for (const tocSection of toc.sections) {
      const indent = '  '.repeat(tocSection.level - 1)
      content += `${indent}${tocSection.title} ................... Page ${tocSection.page}\n`
    }

    // Sections
    content += `\n\n${'='.repeat(60)}\n`
    content += `CONTENT\n`
    content += `${'='.repeat(60)}\n\n`

    for (const section of sections) {
      // Section header
      const headerChar = section.level === 1 ? '=' : section.level === 2 ? '-' : '~'
      content += `\n${headerChar.repeat(60)}\n`
      content += `${section.title}\n`
      content += `${headerChar.repeat(60)}\n\n`

      // Section content
      content += section.content

      // Citations for this section
      if (section.citations && section.citations.length > 0) {
        content += `\n\nCitations: ${section.citations.map(c => `[${c}]`).join(', ')}\n`
      }
    }

    // References section
    content += `\n\n${'='.repeat(60)}\n`
    content += `REFERENCES\n`
    content += `${'='.repeat(60)}\n\n`

    for (let i = 0; i < references.length; i++) {
      const ref = references[i]
      content += `[${i + 1}] `
      if (ref.url) {
        content += `${ref.url}\n`
      } else if (ref.fileName) {
        content += `${ref.fileName}`
        if (ref.page) {
          content += ` (Page ${ref.page})`
        }
        content += `\n`
      } else {
        content += `Source ${i + 1}\n`
      }
    }

    return content
  }

  /**
   * Generate PDF using pdfkit (if available)
   */
  private async generateWithPDFKit(
    sections: PDFSection[],
    toc: TableOfContents,
    references: GroundedAnswer['citations'],
    query: string,
    confidence: number
  ): Promise<Buffer> {
    try {
      // Try to use pdfkit if available
      const PDFDocument = (await import('pdfkit')).default
      const doc = new PDFDocument()

      // Collect PDF data
      const chunks: Buffer[] = []
      doc.on('data', (chunk: Buffer) => chunks.push(chunk))

      // Title
      doc.fontSize(20).text('Answer Report', { align: 'center' })
      doc.moveDown()
      doc.fontSize(12).text(`Query: ${query}`, { align: 'center' })
      doc.text(`Generated: ${new Date().toLocaleString()}`, { align: 'center' })
      doc.text(`Confidence: ${Math.round(confidence * 100)}%`, { align: 'center' })
      doc.addPage()

      // Table of Contents
      doc.fontSize(16).text('Table of Contents')
      doc.moveDown()
      for (const tocSection of toc.sections) {
        doc.fontSize(12).text(`${tocSection.title} ................... Page ${tocSection.page}`)
      }
      doc.addPage()

      // Sections
      for (const section of sections) {
        doc.fontSize(section.level === 1 ? 18 : section.level === 2 ? 16 : 14).text(section.title)
        doc.moveDown()
        doc.fontSize(11).text(section.content)
        doc.moveDown()

        if (section.citations && section.citations.length > 0) {
          doc.fontSize(10).text(`Citations: ${section.citations.map(c => `[${c}]`).join(', ')}`, {
            color: 'blue',
          })
          doc.moveDown()
        }
      }

      // References
      doc.addPage()
      doc.fontSize(16).text('References')
      doc.moveDown()
      for (let i = 0; i < references.length; i++) {
        const ref = references[i]
        doc.fontSize(11).text(`[${i + 1}] ${ref.url || ref.fileName || `Source ${i + 1}`}`)
      }

      doc.end()

      // Wait for PDF to finish
      return new Promise<Buffer>((resolve, reject) => {
        doc.on('end', () => {
          resolve(Buffer.concat(chunks))
        })
        doc.on('error', reject)
      })
    } catch (error: any) {
      // pdfkit not available, return null (fallback to text)
      console.warn('[PDFGenerator] pdfkit not available, using text format:', error.message)
      return Buffer.from('')
    }
  }
}
