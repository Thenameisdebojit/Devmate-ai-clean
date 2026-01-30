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
}

export default function SourceCardsList({ citations, context }: SourceCardsListProps) {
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

  // Determine source type from citation
  const getSourceType = (citation: CitationReference): 'web' | 'kb' | 'workspace' | 'image' => {
    if (citation.url && !citation.fileName) {
      // Web source
      return 'web'
    }
    if (citation.fileName) {
      // Could be KB or Workspace
      // For now, assume KB if it's a file
      return 'kb'
    }
    return 'web' // Default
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
        <SourceCard
          key={`source-${index}`}
          index={index}
          citation={citation}
          snippet={getSnippet(citation, index)}
          sourceType={getSourceType(citation)}
        />
      ))}
    </div>
  )
}
