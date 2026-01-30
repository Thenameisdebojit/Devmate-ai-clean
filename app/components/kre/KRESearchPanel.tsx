/**
 * KRE Search Panel
 * Complete search interface for General domain with all Trust UX components
 */

'use client'

import { useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import KREQueryInput, { SearchScope } from './KREQueryInput'
import KREAnswerDisplay from './KREAnswerDisplay'
import SourceCardsList from './SourceCardsList'
import ConfidenceBar from './ConfidenceBar'
import SearchControls from './SearchControls'
import { KREResponse } from '@/lib/kre/types'
import { BuiltContext } from '@/lib/kre/context/types'

export default function KRESearchPanel() {
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<SearchScope>('all')
  const [isSearching, setIsSearching] = useState(false)
  const [result, setResult] = useState<KREResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [expandedSources, setExpandedSources] = useState(false)
  const [selectedCitationIndex, setSelectedCitationIndex] = useState<number | null>(null)

  const handleSearch = useCallback(async (searchQuery: string, searchScope: SearchScope) => {
    if (!searchQuery.trim()) {
      setError('Please enter a search query')
      return
    }

    setIsSearching(true)
    setError(null)
    setResult(null)
    setQuery(searchQuery)
    setScope(searchScope)

    try {
      // Map scope to API format
      // For now, KRE handles all sources, scope can be used for filtering in future
      const response = await fetch('/api/kre/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: searchQuery,
          domain: 'general',
          format: 'all', // Get all formats
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to search')
      }

      setResult(data)
    } catch (err: any) {
      console.error('KRE Search error:', err)
      setError(err.message || 'Search failed')
    } finally {
      setIsSearching(false)
    }
  }, [])

  const handleSearchAgain = useCallback(() => {
    if (query) {
      handleSearch(query, scope)
    }
  }, [query, scope, handleSearch])

  const handleCitationClick = useCallback((index: number) => {
    setSelectedCitationIndex(index === selectedCitationIndex ? null : index)
    setExpandedSources(true)
  }, [selectedCitationIndex])

  // Calculate source counts from result
  const sourceCounts = result?.context
    ? {
        web: result.context.sources.web,
        kb: result.context.sources.kb,
        workspace: result.context.sources.workspace,
        total:
          result.context.sources.web +
          result.context.sources.kb +
          result.context.sources.workspace +
          result.context.sources.image,
      }
    : undefined

  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-white dark:bg-gray-900">
      {/* Search Input Section */}
      <div className="sticky top-0 z-10 border-b border-gray-200 dark:border-gray-800 bg-white/95 dark:bg-gray-900/95 backdrop-blur-sm p-4 md:p-6">
        <KREQueryInput
          onSearch={handleSearch}
          isLoading={isSearching}
          sourceCounts={sourceCounts}
        />
      </div>

      {/* Results Section */}
      <div className="flex-1 overflow-y-auto min-h-0">
        <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 space-y-6">
          {/* Loading State */}
          <AnimatePresence>
            {isSearching && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center justify-center py-12"
              >
                <div className="w-16 h-16 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-4" />
                <p className="text-gray-600 dark:text-gray-400">
                  Searching the web, your knowledge base, and workspace...
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Error State */}
          <AnimatePresence>
            {error && !isSearching && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg"
              >
                <div className="flex items-start gap-3">
                  <svg
                    className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <div>
                    <p className="font-medium text-red-800 dark:text-red-300">Error</p>
                    <p className="text-sm text-red-700 dark:text-red-400 mt-1">{error}</p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* API Key Guidance */}
          {result && result.answer?.metadata?.fallbackUsed && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg"
            >
              <div className="flex items-start gap-3">
                <svg
                  className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <div>
                  <p className="font-medium text-blue-800 dark:text-blue-300 mb-1">
                    Web Search Unavailable
                  </p>
                  <p className="text-sm text-blue-700 dark:text-blue-400 mb-2">
                    To enable web search and get verified sources, configure one of these API keys in your environment:
                  </p>
                  <ul className="text-sm text-blue-700 dark:text-blue-400 list-disc list-inside space-y-1">
                    <li>
                      <code className="bg-blue-100 dark:bg-blue-900/30 px-1.5 py-0.5 rounded">
                        TAVILY_API_KEY
                      </code>{' '}
                      - Get your key from{' '}
                      <a
                        href="https://tavily.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-blue-900 dark:hover:text-blue-300"
                      >
                        tavily.com
                      </a>
                    </li>
                    <li>
                      <code className="bg-blue-100 dark:bg-blue-900/30 px-1.5 py-0.5 rounded">
                        BRAVE_API_KEY
                      </code>{' '}
                      - Get your key from{' '}
                      <a
                        href="https://brave.com/search/api"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-blue-900 dark:hover:text-blue-300"
                      >
                        brave.com/search/api
                      </a>
                    </li>
                  </ul>
                </div>
              </div>
            </motion.div>
          )}

          {/* Results */}
          <AnimatePresence>
            {result && !isSearching && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="space-y-6"
              >
                {/* Answer Display */}
                {result.answer && (
                  <div>
                    <KREAnswerDisplay answer={result.answer} query={query} />
                  </div>
                )}

                {/* Confidence Bar */}
                {result.confidence !== undefined && (
                  <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
                    <ConfidenceBar confidence={result.confidence} />
                  </div>
                )}

                {/* Search Controls */}
                <div className="flex items-center justify-between">
                  <SearchControls
                    onSearchAgain={handleSearchAgain}
                    onExpandSources={() => setExpandedSources(!expandedSources)}
                    isLoading={isSearching}
                    isExpanded={expandedSources}
                  />
                </div>

                {/* Source Cards */}
                {result.answer?.citations && result.answer.citations.length > 0 && (
                  <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                        <svg
                          className="w-5 h-5 text-indigo-600"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                          />
                        </svg>
                        Sources ({result.answer.citations.length})
                      </h3>
                    </div>
                    <SourceCardsList
                      citations={result.answer.citations}
                      context={result.context}
                    />
                  </div>
                )}

                {/* Multimodal Content */}
                {result.multimodal && (
                  <div className="space-y-4">
                    {/* PDF Download */}
                    {result.multimodal.pdf && (
                      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h4 className="font-medium text-gray-900 dark:text-white">
                              PDF Report Available
                            </h4>
                            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                              {result.multimodal.pdf.pageCount} pages
                            </p>
                          </div>
                          <a
                            href={result.multimodal.pdf.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
                          >
                            Download PDF
                          </a>
                        </div>
                      </div>
                    )}

                    {/* Images */}
                    {result.multimodal.images && result.multimodal.images.length > 0 && (
                      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
                        <h4 className="font-medium text-gray-900 dark:text-white mb-4">
                          Related Images ({result.multimodal.images.length})
                        </h4>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                          {result.multimodal.images.map((image, index) => (
                            <div
                              key={index}
                              className="rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700"
                            >
                              <img
                                src={image.url}
                                alt={image.caption}
                                className="w-full h-32 object-cover"
                              />
                              <div className="p-2">
                                <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2">
                                  {image.caption}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Empty State */}
          {!result && !isSearching && !error && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-600 flex items-center justify-center mb-6 shadow-2xl shadow-indigo-500/20">
                <svg
                  className="w-10 h-10 text-white"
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
              </div>
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-3">
                Search Your Knowledge
              </h3>
              <p className="text-gray-600 dark:text-gray-400 max-w-md">
                Ask questions and get answers from the web, your knowledge base, and workspace
                files — all with citations and sources.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
