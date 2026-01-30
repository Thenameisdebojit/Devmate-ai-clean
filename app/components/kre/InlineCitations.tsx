/**
 * Inline Citations
 * Citation rendering system that processes answer text and renders citation chips
 */

'use client'

import { useMemo } from 'react'
import CitationChip from './CitationChip'
import { CitationReference } from '@/lib/kre/generation/types'

interface InlineCitationsProps {
  answerText: string
  citations: CitationReference[]
  onCitationClick?: (index: number) => void
}

export default function InlineCitations({
  answerText,
  citations,
  onCitationClick,
}: InlineCitationsProps) {
  // Parse answer text to find citation markers and replace with CitationChip components
  const processedText = useMemo(() => {
    const parts: (string | JSX.Element)[] = []
    let lastIndex = 0
    const citationRegex = /\[(\d+)\]/g
    let match

    while ((match = citationRegex.exec(answerText)) !== null) {
      // Add text before citation
      if (match.index > lastIndex) {
        parts.push(answerText.substring(lastIndex, match.index))
      }

      // Add citation chip
      const citationIndex = parseInt(match[1]) - 1
      if (citationIndex >= 0 && citationIndex < citations.length) {
        parts.push(
          <CitationChip
            key={`citation-${match.index}`}
            index={citationIndex}
            citation={citations[citationIndex]}
            onClick={() => onCitationClick?.(citationIndex)}
          />
        )
      } else {
        // Keep original marker if citation not found
        parts.push(match[0])
      }

      lastIndex = match.index + match[0].length
    }

    // Add remaining text
    if (lastIndex < answerText.length) {
      parts.push(answerText.substring(lastIndex))
    }

    return parts.length > 0 ? parts : [answerText]
  }, [answerText, citations, onCitationClick])

  return (
    <div className="flex flex-wrap items-center gap-1 text-sm text-gray-600 dark:text-gray-400">
      <span className="font-medium mr-2">Sources:</span>
      {citations.map((citation, index) => (
        <CitationChip
          key={`source-${index}`}
          index={index}
          citation={citation}
          onClick={() => onCitationClick?.(index)}
        />
      ))}
    </div>
  )
}
