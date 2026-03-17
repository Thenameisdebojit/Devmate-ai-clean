/**
 * Source Card
 * Individual expandable source card with preview, snippet, and open button
 */

'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { CitationReference } from '@/lib/kre/generation/types'

interface SourceCardProps {
  index: number
  citation: CitationReference
  snippet?: string
  sourceType?: 'web' | 'kb' | 'workspace' | 'image'
  isHighlighted?: boolean
}

export default function SourceCard({
  index,
  citation,
  snippet,
  sourceType = 'web',
  isHighlighted = false,
}: SourceCardProps) {
  const [isExpanded, setIsExpanded] = useState(false)

  const getSourceTitle = () => {
    if (citation.fileName) {
      return citation.fileName
    }
    if (citation.url) {
      try {
        const url = new URL(citation.url)
        return url.hostname.replace('www.', '')
      } catch {
        return citation.url.substring(0, 50) + '...'
      }
    }
    return `Source ${index + 1}`
  }

  const getSourceTypeLabel = () => {
    switch (sourceType) {
      case 'web':
        return 'Web'
      case 'kb':
        return 'Knowledge Base'
      case 'workspace':
        return 'Workspace'
      case 'image':
        return 'Image'
      default:
        return 'Source'
    }
  }

  const getSourceTypeColor = () => {
    switch (sourceType) {
      case 'web':
        return 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400'
      case 'kb':
        return 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
      case 'workspace':
        return 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400'
      case 'image':
        return 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400'
      default:
        return 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-400'
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ 
        opacity: 1, 
        y: 0,
        backgroundColor: isHighlighted ? 'rgba(33, 128, 141, 0.1)' : undefined
      }}
      transition={{ delay: index * 0.05 }}
      className={`bg-white dark:bg-[#2A2C2C] rounded-2xl border border-gray-200/50 dark:border-gray-700/50 overflow-hidden hover:shadow-sm transition-all ${
        isHighlighted 
          ? 'border-[#21808d] shadow-md ring-1 ring-[#21808d]/20' 
          : ''
      }`}
    >
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full px-3 sm:px-4 py-3 sm:py-4 flex items-start gap-2 sm:gap-3 text-left hover:bg-gray-50/50 dark:hover:bg-gray-700/30 transition-colors"
      >
        {/* Citation Number - Teal circle */}
        <span className="flex-shrink-0 w-5 h-5 sm:w-6 sm:h-6 bg-[#21808d] text-white rounded-full flex items-center justify-center text-[10px] sm:text-xs font-bold">
          {index + 1}
        </span>

        {/* Source Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 mb-1 flex-wrap">
            <h4 className="text-sm sm:text-base font-semibold text-gray-900 dark:text-white truncate hover:text-[#21808d] dark:hover:text-[#21808d] transition-colors">
              {getSourceTitle()}
            </h4>
            <span className="text-[10px] sm:text-[12px] text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              {getSourceTypeLabel()}
            </span>
          </div>

          {citation.url && (
            <p className="text-xs sm:text-[13px] text-gray-500 dark:text-gray-400 truncate break-all">
              {citation.url}
            </p>
          )}

          {citation.page && (
            <p className="text-[10px] sm:text-xs text-gray-500 dark:text-gray-400 mt-1">
              Page {citation.page}
            </p>
          )}

          {snippet && !isExpanded && (
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-2 line-clamp-2 leading-relaxed">
              {snippet}
            </p>
          )}
        </div>

        {/* Expand Icon */}
        <svg
          className={`w-5 h-5 text-gray-400 transition-transform flex-shrink-0 ${
            isExpanded ? 'rotate-180' : ''
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {/* Expanded Content */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="border-t border-gray-200 dark:border-gray-700"
          >
            <div className="px-4 py-4">
              {snippet && (
                <p className="text-sm text-gray-700 dark:text-gray-300 mb-3 whitespace-pre-wrap break-words">
                  {snippet}
                </p>
              )}

              <div className="flex items-center gap-2">
                {citation.url && (
                  <a
                    href={citation.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-[#21808d] dark:text-[#21808d] hover:text-[#1a6b77] dark:hover:text-[#1a6b77] hover:bg-[#21808d]/10 dark:hover:bg-[#21808d]/20 rounded-lg transition-colors"
                  >
                    Open Original
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                      />
                    </svg>
                  </a>
                )}

                {citation.fileName && !citation.url && (
                  <span className="text-sm text-gray-500 dark:text-gray-400">
                    {citation.fileName}
                    {citation.page && ` (Page ${citation.page})`}
                  </span>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
