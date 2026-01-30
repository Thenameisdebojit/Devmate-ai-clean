/**
 * Search Controls
 * Search action controls including search again, expand sources, refresh context
 */

'use client'

import { useState } from 'react'
import SearchAgainButton from './SearchAgainButton'

interface SearchControlsProps {
  onSearchAgain: () => void | Promise<void>
  onExpandSources?: () => void
  onRefreshContext?: () => void
  isLoading?: boolean
  isExpanded?: boolean
}

export default function SearchControls({
  onSearchAgain,
  onExpandSources,
  onRefreshContext,
  isLoading = false,
  isExpanded = false,
}: SearchControlsProps) {
  return (
    <div className="flex items-center gap-3 flex-wrap">
      <SearchAgainButton onSearchAgain={onSearchAgain} isLoading={isLoading} />

      {onExpandSources && (
        <button
          onClick={onExpandSources}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
        >
          <svg
            className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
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
          <span>{isExpanded ? 'Collapse' : 'Expand'} Sources</span>
        </button>
      )}

      {onRefreshContext && (
        <button
          onClick={onRefreshContext}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
        >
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
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          <span>Refresh Context</span>
        </button>
      )}
    </div>
  )
}
