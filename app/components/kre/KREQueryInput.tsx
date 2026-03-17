/**
 * KRE Query Input
 * Search input with mode toggle
 */

'use client'

import { useState, KeyboardEvent } from 'react'
import SearchModeToggle from './SearchModeToggle'
import { SearchScope } from './SearchScopeSelector'

interface KREQueryInputProps {
  onSearch: (query: string, scope: SearchScope) => void | Promise<void>
  onScopeChange?: (scope: SearchScope) => void
  isLoading?: boolean
  initialQuery?: string
  initialScope?: SearchScope
  sourceCounts?: {
    web?: number
    kb?: number
    workspace?: number
    total?: number
  }
}

export default function KREQueryInput({
  onSearch,
  onScopeChange,
  isLoading = false,
  initialQuery = '',
  initialScope = 'all',
  sourceCounts,
}: KREQueryInputProps) {
  const [query, setQuery] = useState(initialQuery)
  const [scope, setScope] = useState<SearchScope>(initialScope)
  
  const handleScopeChange = (newScope: SearchScope) => {
    setScope(newScope)
    onScopeChange?.(newScope)
  }

  const handleSearch = () => {
    if (query.trim() && !isLoading) {
      onSearch(query.trim(), scope)
    }
  }

  const handleKeyPress = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSearch()
    }
  }

  return (
    <div className="space-y-4">
      {/* Search Input */}
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder="Ask anything... Search the web, your knowledge base, or workspace files"
          disabled={isLoading}
          className="w-full px-4 py-3 pl-12 pr-32 text-base bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed"
        />
        <svg
          className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
        <button
          onClick={handleSearch}
          disabled={!query.trim() || isLoading}
          className="absolute right-2 top-1/2 transform -translate-y-1/2 px-4 py-1.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            'Search'
          )}
        </button>
      </div>

      {/* Mode Toggle */}
      <SearchModeToggle mode={scope} onModeChange={handleScopeChange} sourceCounts={sourceCounts} compact />
    </div>
  )
}
