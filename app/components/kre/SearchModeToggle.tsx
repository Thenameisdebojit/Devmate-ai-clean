/**
 * Search Mode Toggle
 * Toggle between Web / My Knowledge / Workspace / All modes
 */

'use client'

import SearchScopeSelector, { SearchScope } from './SearchScopeSelector'

interface SearchModeToggleProps {
  mode: SearchScope
  onModeChange: (mode: SearchScope) => void
  sourceCounts?: {
    web?: number
    kb?: number
    workspace?: number
    total?: number
  }
  compact?: boolean
}

export default function SearchModeToggle({
  mode,
  onModeChange,
  sourceCounts,
  compact = false,
}: SearchModeToggleProps) {
  if (compact) {
    // Compact tab-style toggle
    return (
      <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
        {(['web', 'kb', 'workspace', 'all'] as SearchScope[]).map((m) => (
          <button
            key={m}
            onClick={() => onModeChange(m)}
            className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
              mode === m
                ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            {m === 'kb' ? 'My KB' : m === 'workspace' ? 'Workspace' : m.charAt(0).toUpperCase() + m.slice(1)}
            {sourceCounts && getSourceCount(m, sourceCounts) !== undefined && (
              <span className="ml-1.5 text-xs opacity-75">
                ({getSourceCount(m, sourceCounts)})
              </span>
            )}
          </button>
        ))}
      </div>
    )
  }

  // Full selector
  return <SearchScopeSelector scope={mode} onScopeChange={onModeChange} sourceCounts={sourceCounts} />
}

function getSourceCount(mode: SearchScope, counts: SearchModeToggleProps['sourceCounts']) {
  if (!counts) return undefined
  switch (mode) {
    case 'web':
      return counts.web
    case 'kb':
      return counts.kb
    case 'workspace':
      return counts.workspace
    case 'all':
      return counts.total
    default:
      return undefined
  }
}
