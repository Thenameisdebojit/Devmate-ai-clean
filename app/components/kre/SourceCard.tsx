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
}

export default function SourceCard({
  index,
  citation,
  snippet,
  sourceType = 'web',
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
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden hover:shadow-md transition-shadow"
    >
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full px-4 py-3 flex items-start gap-3 text-left hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
      >
        {/* Citation Number */}
        <span className="flex-shrink-0 w-8 h-8 bg-indigo-100 dark:bg-indigo-900 text-indigo-600 dark:text-indigo-400 rounded-full flex items-center justify-center text-sm font-semibold">
          {index + 1}
        </span>

        {/* Source Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h4 className="font-semibold text-gray-900 dark:text-white truncate">
              {getSourceTitle()}
            </h4>
            <span
              className={`px-2 py-0.5 text-xs font-medium rounded ${getSourceTypeColor()}`}
            >
              {getSourceTypeLabel()}
            </span>
          </div>

          {citation.url && (
            <p className="text-sm text-indigo-600 dark:text-indigo-400 truncate break-all">
              {citation.url}
            </p>
          )}

          {citation.page && (
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Page {citation.page}
            </p>
          )}

          {snippet && !isExpanded && (
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 line-clamp-2">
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
            <div className="px-4 py-3 bg-gray-50 dark:bg-gray-700/30">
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
                    className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 rounded-lg transition-colors"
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
