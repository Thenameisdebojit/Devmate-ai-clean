/**
 * Citation Chip
 * Individual clickable citation marker
 */

'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { CitationReference } from '@/lib/kre/generation/types'

interface CitationChipProps {
  index: number
  citation: CitationReference
  onClick?: () => void
}

export default function CitationChip({ index, citation, onClick }: CitationChipProps) {
  const [isHovered, setIsHovered] = useState(false)

  const getSourceLabel = () => {
    if (citation.url) {
      try {
        const url = new URL(citation.url)
        return url.hostname.replace('www.', '')
      } catch {
        return citation.url.substring(0, 30) + '...'
      }
    }
    if (citation.fileName) {
      return citation.fileName
    }
    return 'Source'
  }

  return (
    <span className="relative inline-block">
      <button
        onClick={onClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className="inline-flex items-center justify-center w-6 h-6 text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30 rounded-full hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors cursor-pointer"
        aria-label={`Citation ${index + 1}: ${getSourceLabel()}`}
      >
        {index + 1}
      </button>

      {/* Hover Tooltip */}
      <AnimatePresence>
        {isHovered && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 5 }}
            className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 z-50"
          >
            <div className="bg-gray-900 dark:bg-gray-800 text-white text-xs rounded-lg px-3 py-2 shadow-lg max-w-xs whitespace-nowrap">
              <div className="font-semibold mb-1">{getSourceLabel()}</div>
              {citation.page && (
                <div className="text-gray-400">Page {citation.page}</div>
              )}
              <div className="absolute bottom-0 left-1/2 transform -translate-x-1/2 translate-y-full w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-gray-900 dark:border-t-gray-800"></div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </span>
  )
}
