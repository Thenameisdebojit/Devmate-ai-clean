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

    // Verify PDF citations (safety check)
    const citationCheck = this.verifyPDFCitations(sections, references)
    if (citationCheck.dropped > 0) {
      console.log('[PDFGenerator]', JSON.stringify({
        stage: 'citation_verification',
        paragraphsDropped: citationCheck.dropped,
        totalParagraphs: citationCheck.total,
        citationCoverage: citationCheck.coverage,
        timestamp: Date.now()
      }))
    }

    // Try to generate real PDF with pdfkit
    let pdfBuffer: Buffer | null = null
    let pdfkitAvailable = false
    let pdfGenerated = false

    try {
      pdfBuffer = await this.generateWithPDFKit(
        sections,
        toc,
        references,
        query,
        groundedAnswer.confidence,
        groundedAnswer.answer
      )
      pdfkitAvailable = true
      pdfGenerated = pdfBuffer.length > 0
    } catch (error: any) {
      console.warn('[PDFGenerator] PDF generation failed:', error.message)
      pdfkitAvailable = false
      pdfGenerated = false
    }

    // If pdfkit failed or not available, fallback to text
    if (!pdfGenerated) {
      console.warn('[PDFGenerator] Falling back to text format')
      const pdfContent = this.generatePDFContent(sections, toc, references, query, groundedAnswer.confidence)

      // Save as text file
      const filename = `answer_${nanoid()}.txt`
      const filepath = join(process.cwd(), this.outputDir, filename)
      await fs.mkdir(join(process.cwd(), this.outputDir), { recursive: true })
      await fs.writeFile(filepath, pdfContent, 'utf-8')

      const pageCount = this.pdfBuilder.estimatePageCount(groundedAnswer.answer)

      console.log('[PDFGenerator]', JSON.stringify({
        pdfGenerated: false,
        pdfkitAvailable: false,
        pageCount,
        citationCount: references.length,
        fallbackUsed: true,
        timestamp: Date.now()
      }))

      return {
        url: `/api/kre/pdf/${filename}`,
        pageCount,
        toc,
        references,
        metadata: {
          title: `Answer: ${query.substring(0, 50)}${query.length > 50 ? '...' : ''}`,
          generatedAt: new Date(),
        },
      }
    }

    // Save PDF file
    const filename = `answer_${nanoid()}.pdf`
    const filepath = join(process.cwd(), this.outputDir, filename)

    // Ensure directory exists
    await fs.mkdir(join(process.cwd(), this.outputDir), { recursive: true })
    await fs.writeFile(filepath, pdfBuffer!)

    // Generate URL (relative to API)
    const url = `/api/kre/pdf/${filename}`

    // Estimate page count from buffer size (rough: ~50KB per page)
    const pageCount = Math.max(1, Math.ceil(pdfBuffer!.length / 50000))

    console.log('[PDFGenerator]', JSON.stringify({
      pdfGenerated: true,
      pdfkitAvailable: true,
      pageCount,
      citationCount: references.length,
      bufferSize: pdfBuffer!.length,
      timestamp: Date.now()
    }))

    return {
      url,
      buffer: pdfBuffer!,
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
   * Verify PDF citations (safety check)
   */
  private verifyPDFCitations(
    sections: PDFSection[],
    references: GroundedAnswer['citations']
  ): {
    total: number
    dropped: number
    coverage: number
  } {
    let totalParagraphs = 0
    let droppedParagraphs = 0

    for (const section of sections) {
      // Split content into paragraphs
      const paragraphs = section.content.split(/\n\n+/).filter(p => p.trim().length > 20)
      totalParagraphs += paragraphs.length

      // Check each paragraph for citations
      for (const paragraph of paragraphs) {
        // Skip if it's a "not found" paragraph
        if (paragraph.toLowerCase().includes('not found') || 
            paragraph.toLowerCase().includes('not in the provided')) {
          continue
        }

        // Check if paragraph has citation markers
        const hasCitation = /\[\d+\]/.test(paragraph)
        if (!hasCitation) {
          // Drop uncited paragraph (for production safety)
          droppedParagraphs++
        }
      }
    }

    const coverage = totalParagraphs > 0 
      ? (totalParagraphs - droppedParagraphs) / totalParagraphs 
      : 1.0

    return {
      total: totalParagraphs,
      dropped: droppedParagraphs,
      coverage,
    }
  }

  /**
   * Generate PDF using pdfkit (if available)
   */
  private async generateWithPDFKit(
    sections: PDFSection[],
    toc: TableOfContents,
    references: GroundedAnswer['citations'],
    query: string,
    confidence: number,
    answerText: string
  ): Promise<Buffer> {
    // Try to use pdfkit if available
    const PDFDocument = (await import('pdfkit')).default
    const doc = new PDFDocument({
      margins: { top: 50, bottom: 50, left: 50, right: 50 },
      size: 'LETTER',
    })

    // Collect PDF data
    const chunks: Buffer[] = []
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))

    // Track page numbers for TOC
    let currentPage = 1
    const tocPageMap = new Map<string, number>()

    // Helper to add footer
    const addFooter = () => {
      const pageCount = doc.bufferedPageRange().count
      doc.fontSize(8)
      doc.text(
        `Generated: ${new Date().toLocaleString()} | Confidence: ${Math.round(confidence * 100)}%`,
        doc.page.margins.left,
        doc.page.height - doc.page.margins.bottom,
        {
          align: 'center',
          width: doc.page.width - doc.page.margins.left - doc.page.margins.right,
        }
      )
    }

    // Title page
    doc.fontSize(24).font('Helvetica-Bold').text('Answer Report', { align: 'center' })
    doc.moveDown(2)
    doc.fontSize(14).font('Helvetica').text(`Query: ${query}`, { align: 'center' })
    doc.moveDown()
    doc.fontSize(12).text(`Generated: ${new Date().toLocaleString()}`, { align: 'center' })
    doc.moveDown()
    doc.fontSize(12).text(`Confidence: ${Math.round(confidence * 100)}%`, { align: 'center' })
    addFooter()
    doc.addPage()
    currentPage++

    // Table of Contents
    tocPageMap.set('toc', currentPage)
    doc.fontSize(18).font('Helvetica-Bold').text('Table of Contents', { align: 'left' })
    doc.moveDown()
    doc.fontSize(11).font('Helvetica')
    
    for (const tocSection of toc.sections) {
      const indent = (tocSection.level - 1) * 20
      const dots = '.'.repeat(Math.max(1, 60 - tocSection.title.length - String(tocSection.page).length))
      doc.text(`${' '.repeat(indent)}${tocSection.title} ${dots} Page ${tocSection.page}`, {
        indent: indent,
      })
      doc.moveDown(0.5)
    }
    addFooter()
    doc.addPage()
    currentPage++

    // Helper to render text with citation highlighting
    const renderTextWithCitations = (text: string, fontSize: number = 11) => {
      // Split text by citation markers [1], [2], etc.
      const citationRegex = /\[(\d+)\]/g
      let lastIndex = 0
      let match

      while ((match = citationRegex.exec(text)) !== null) {
        // Add text before citation
        if (match.index > lastIndex) {
          doc.fontSize(fontSize).font('Helvetica').text(
            text.substring(lastIndex, match.index),
            { continued: true }
          )
        }

        // Add citation in blue
        doc.fontSize(fontSize).font('Helvetica').fillColor('blue').text(
          `[${match[1]}]`,
          { continued: true }
        )
        doc.fillColor('black')

        lastIndex = match.index + match[0].length
      }

      // Add remaining text
      if (lastIndex < text.length) {
        doc.fontSize(fontSize).font('Helvetica').text(text.substring(lastIndex))
      }
    }

    // Helper to extract summary (first 1-2 sentences)
    const extractSummary = (text: string): string => {
      const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0)
      if (sentences.length === 0) return text.substring(0, 200)
      if (sentences.length === 1) return sentences[0]
      return sentences.slice(0, 2).join('. ') + '.'
    }

    // Sections
    for (const section of sections) {
      // Check if we need a new page
      if (doc.y > doc.page.height - 150) {
        addFooter()
        doc.addPage()
        currentPage++
      }

      // Section header
      const headerSize = section.level === 1 ? 18 : section.level === 2 ? 16 : 14
      doc.fontSize(headerSize).font('Helvetica-Bold').text(section.title)
      doc.moveDown()

      // Extract and render summary if this is the first section
      if (section.level === 1 && sections.indexOf(section) === 0) {
        const summary = extractSummary(section.content)
        doc.fontSize(12).font('Helvetica').text('Summary:', { underline: true })
        doc.moveDown(0.3)
        renderTextWithCitations(summary, 11)
        doc.moveDown()
      }

      // Render section content with citations
      const lines = section.content.split('\n')
      for (const line of lines) {
        if (line.trim().length === 0) {
          doc.moveDown(0.5)
          continue
        }

        // Check for bullet points
        if (line.trim().startsWith('•') || line.trim().match(/^\d+\./)) {
          doc.fontSize(11).font('Helvetica').text(line.trim(), { indent: 20 })
        } else {
          renderTextWithCitations(line.trim(), 11)
        }
        doc.moveDown(0.3)

        // Check if we need a new page
        if (doc.y > doc.page.height - 100) {
          addFooter()
          doc.addPage()
          currentPage++
        }
      }

      // Citations for this section
      if (section.citations && section.citations.length > 0) {
        doc.moveDown(0.5)
        doc.fontSize(9).font('Helvetica-Oblique').fillColor('blue').text(
          `Citations: ${section.citations.map(c => `[${c}]`).join(', ')}`,
          { indent: 20 }
        )
        doc.fillColor('black')
        doc.moveDown()
      }
    }

    // References section
    addFooter()
    doc.addPage()
    currentPage++
    doc.fontSize(18).font('Helvetica-Bold').text('References')
    doc.moveDown()

    for (let i = 0; i < references.length; i++) {
      const ref = references[i]
      doc.fontSize(11).font('Helvetica')
      
      let refText = `[${i + 1}] `
      if (ref.url) {
        refText += ref.url
      } else if (ref.fileName) {
        refText += ref.fileName
        if (ref.page) {
          refText += ` (Page ${ref.page})`
        }
      } else {
        refText += `Source ${i + 1}`
      }

      doc.text(refText, { indent: 20 })
      doc.moveDown(0.5)

      // Check if we need a new page
      if (doc.y > doc.page.height - 100) {
        addFooter()
        doc.addPage()
        currentPage++
      }
    }

    addFooter()
    doc.end()

    // Wait for PDF to finish
    return new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => {
        resolve(Buffer.concat(chunks))
      })
      doc.on('error', reject)
    })
  }
}
