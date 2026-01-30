/**
 * PDF Download Endpoint
 * Serves generated PDF files
 */

import { NextRequest, NextResponse } from 'next/server'
import { promises as fs } from 'fs'
import { join } from 'path'

/**
 * GET /api/kre/pdf/[filename]
 * Download generated PDF
 */
export async function GET(
  req: NextRequest,
  { params }: { params: { filename: string } }
) {
  try {
    const filename = params.filename

    // Security: validate filename (prevent path traversal)
    if (!/^answer_[a-zA-Z0-9_-]+\.pdf$/.test(filename)) {
      return NextResponse.json({ error: 'Invalid filename' }, { status: 400 })
    }

    const pdfDir = process.env.KRE_PDF_OUTPUT_DIR || '.devmate/kre/pdfs'
    const filepath = join(process.cwd(), pdfDir, filename)

    // Check if file exists
    try {
      await fs.access(filepath)
    } catch {
      return NextResponse.json({ error: 'PDF not found' }, { status: 404 })
    }

    // Read PDF file
    const pdfBuffer = await fs.readFile(filepath)

    // Return PDF with appropriate headers
    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': pdfBuffer.length.toString(),
      },
    })
  } catch (error: any) {
    console.error('[KRE-PDF] Error serving PDF:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to serve PDF' },
      { status: 500 }
    )
  }
}
