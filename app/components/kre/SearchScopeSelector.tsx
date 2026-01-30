/**
 * Search Scope Selector
 * Scope configuration for search modes
 */

'use client'

export type SearchScope = 'web' | 'kb' | 'workspace' | 'all'

interface SearchScopeSelectorProps {
  scope: SearchScope
  onScopeChange: (scope: SearchScope) => void
  sourceCounts?: {
    web?: number
    kb?: number
    workspace?: number
    total?: number
  }
}

export default function SearchScopeSelector({
  scope,
  onScopeChange,
  sourceCounts,
}: SearchScopeSelectorProps) {
  const modes: Array<{ value: SearchScope; label: string; description: string }> = [
    {
      value: 'web',
      label: 'Web',
      description: 'Search the web',
    },
    {
      value: 'kb',
      label: 'My Knowledge',
      description: 'Search your knowledge base',
    },
    {
      value: 'workspace',
      label: 'Workspace',
      description: 'Search workspace files',
    },
    {
      value: 'all',
      label: 'All',
      description: 'Search all sources',
    },
  ]

  const getSourceCount = (mode: SearchScope) => {
    if (!sourceCounts) return undefined
    switch (mode) {
      case 'web':
        return sourceCounts.web
      case 'kb':
        return sourceCounts.kb
      case 'workspace':
        return sourceCounts.workspace
      case 'all':
        return sourceCounts.total
      default:
        return undefined
    }
  }

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
        Search Scope
      </label>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {modes.map((mode) => {
          const count = getSourceCount(mode.value)
          const isActive = scope === mode.value

          return (
            <button
              key={mode.value}
              onClick={() => onScopeChange(mode.value)}
              className={`p-3 rounded-lg border-2 transition-all text-left ${
                isActive
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/30'
                  : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span
                  className={`font-semibold ${
                    isActive
                      ? 'text-indigo-700 dark:text-indigo-400'
                      : 'text-gray-700 dark:text-gray-300'
                  }`}
                >
                  {mode.label}
                </span>
                {count !== undefined && (
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      isActive
                        ? 'bg-indigo-200 dark:bg-indigo-800 text-indigo-700 dark:text-indigo-400'
                        : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">{mode.description}</p>
            </button>
          )
        })}
      </div>
    </div>
  )
}
