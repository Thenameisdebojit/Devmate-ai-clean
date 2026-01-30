/**
 * PDF Builder
 * Builds PDF documents from structured content
 */

import { PDFAnswer, TableOfContents } from './types'
import { CitationReference } from '../generation/types'

export interface PDFSection {
  title: string
  content: string
  level: number
  citations?: number[]
}

export class PDFBuilder {
  /**
   * Build PDF document structure
   */
  buildStructure(
    answer: string,
    citations: CitationReference[],
    query: string
  ): {
    sections: PDFSection[]
    toc: TableOfContents
    references: CitationReference[]
  } {
    // Split answer into sections (by headers)
    const sections: PDFSection[] = []
    const lines = answer.split('\n')
    let currentSection: PDFSection | null = null
    let pageNumber = 1

    const toc: TableOfContents = {
      sections: [],
    }

    for (const line of lines) {
      // Detect headers
      if (line.startsWith('# ')) {
        if (currentSection) {
          sections.push(currentSection)
        }
        currentSection = {
          title: line.substring(2).trim(),
          content: '',
          level: 1,
        }
        toc.sections.push({
          title: currentSection.title,
          page: pageNumber,
          level: 1,
        })
        pageNumber++
      } else if (line.startsWith('## ')) {
        if (currentSection) {
          sections.push(currentSection)
        }
        currentSection = {
          title: line.substring(3).trim(),
          content: '',
          level: 2,
        }
        toc.sections.push({
          title: currentSection.title,
          page: pageNumber,
          level: 2,
        })
        pageNumber++
      } else if (line.startsWith('### ')) {
        if (currentSection) {
          sections.push(currentSection)
        }
        currentSection = {
          title: line.substring(4).trim(),
          content: '',
          level: 3,
        }
        toc.sections.push({
          title: currentSection.title,
          page: pageNumber,
          level: 3,
        })
        pageNumber++
      } else if (currentSection) {
        // Add to current section
        currentSection.content += line + '\n'
      } else {
        // Create default section if none exists
        if (!currentSection) {
          currentSection = {
            title: 'Answer',
            content: '',
            level: 1,
          }
          toc.sections.push({
            title: currentSection.title,
            page: 1,
            level: 1,
          })
        }
        currentSection.content += line + '\n'
      }
    }

    // Add final section
    if (currentSection) {
      sections.push(currentSection)
    }

    // Extract citations from content
    for (const section of sections) {
      const citationMatches = section.content.match(/\[(\d+)\]/g)
      if (citationMatches) {
        section.citations = citationMatches
          .map(m => parseInt(m.replace(/[\[\]]/g, '')))
          .filter(id => !isNaN(id))
      }
    }

    return {
      sections,
      toc,
      references: citations,
    }
  }

  /**
   * Estimate page count
   */
  estimatePageCount(content: string): number {
    // Rough estimate: ~500 words per page, ~5 chars per word
    const charsPerPage = 500 * 5
    return Math.max(1, Math.ceil(content.length / charsPerPage))
  }
}
