/**
 * Source Cards List
 * List of expandable source cards
 */

'use client'

import SourceCard from './SourceCard'
import { CitationReference } from '@/lib/kre/generation/types'
import { BuiltContext } from '@/lib/kre/context/types'

interface SourceCardsListProps {
  citations: CitationReference[]
  context?: BuiltContext
  selectedIndex?: number | null
}

export default function SourceCardsList({ citations, context, selectedIndex }: SourceCardsListProps) {
  // Get snippet from context if available
  const getSnippet = (citation: CitationReference, index: number) => {
    if (context) {
      // Try to find citation in context by chunk_id
      const contextCitation = context.citations.find(
        (c) => String(c.id) === String(citation.chunk_id)
      )
      if (contextCitation?.snippet) {
        return contextCitation.snippet
      }
    }
    return undefined
  }

  // Determine source type from context when available (production-grade: web | kb | workspace | image)
  const getSourceType = (citation: CitationReference): 'web' | 'kb' | 'workspace' | 'image' => {
    if (context) {
      const ctxCitation = context.citations.find(
        (c) => String(c.id) === String(citation.chunk_id)
      )
      if (ctxCitation?.source) return ctxCitation.source
    }
    if (citation.url && !citation.fileName) return 'web'
    if (citation.fileName) return 'kb'
    return 'web'
  }

  if (citations.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500 dark:text-gray-400">
        <p>No sources available</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {citations.map((citation, index) => (
        <div key={`source-${index}`} id={`source-${index}`}>
          <SourceCard
            index={index}
            citation={citation}
            snippet={getSnippet(citation, index)}
            sourceType={getSourceType(citation)}
            isHighlighted={selectedIndex === index}
          />
        </div>
      ))}
    </div>
  )
}
