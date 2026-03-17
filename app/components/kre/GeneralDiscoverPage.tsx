'use client'

import { useState, useEffect } from 'react'
import { FiBookmark, FiCheck, FiChevronDown, FiGlobe, FiHeart, FiMoreHorizontal, FiShare2, FiStar } from 'react-icons/fi'
import GeneralDiscoverArticleView from '@/app/components/kre/GeneralDiscoverArticleView'

const TOPICS = [
  'Tech & Science',
  'Business',
  'Arts & Culture',
  'Sports',
  'Entertainment',
  'Science',
  'Health',
]

interface DiscoverArticle {
  id: string
  title: string
  description: string
  url: string
  image?: string
  source: string
  sourceUrl?: string
  sourcesCount?: number
  publishedAt: string
  timeAgo: string
}

function getTopicParam(activeFilter: string, selectedTopic: string | null): string {
  if (activeFilter === 'topics' && selectedTopic) return selectedTopic
  return activeFilter === 'for-you' ? 'for-you' : 'top'
}

type GeneralDiscoverPageProps = {
  onOpenInChat?: (article: DiscoverArticle) => void
}

export default function GeneralDiscoverPage({ onOpenInChat }: GeneralDiscoverPageProps) {
  const [activeFilter, setActiveFilter] = useState<'for-you' | 'top' | 'topics'>('for-you')
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null)
  const [topicsOpen, setTopicsOpen] = useState(false)
  const [articles, setArticles] = useState<DiscoverArticle[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notConfigured, setNotConfigured] = useState<boolean | null>(null)
  const [meta, setMeta] = useState<any>(null)
  const [bookmarks, setBookmarks] = useState<Record<string, boolean>>({})
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [selectedArticle, setSelectedArticle] = useState<DiscoverArticle | null>(null)

  const topicParam = getTopicParam(activeFilter, selectedTopic)

  useEffect(() => {
    let cancelled = false
    fetch('/api/discover/status')
      .then((r) => r.json())
      .then((d) => { if (!cancelled) setNotConfigured(d.configured === false) })
      .catch(() => { if (!cancelled) setNotConfigured(null) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('devmate_discover_bookmarks')
      if (!raw) return
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') setBookmarks(parsed)
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem('devmate_discover_bookmarks', JSON.stringify(bookmarks))
    } catch {
      // ignore
    }
  }, [bookmarks])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    
    fetch(`/api/discover/news?topic=${encodeURIComponent(topicParam)}&max=20`)
      .then(async (res) => {
        if (!res.ok) {
          let errorData: any = {}
          try {
            errorData = await res.json()
          } catch {
            errorData = { error: `HTTP ${res.status}: ${res.statusText}` }
          }
          
          // Handle different error types
          if (res.status === 503) {
            throw new Error(errorData.error || 'News API not configured')
          } else if (res.status === 401) {
            throw new Error(errorData.error || 'Invalid API key')
          } else if (res.status === 429) {
            throw new Error(errorData.error || 'Rate limit exceeded')
          } else {
            // Show the actual error message from API
            const errorMsg = errorData.details || errorData.error || `Failed to load news (${res.status})`
            throw new Error(errorMsg)
          }
        }
        return res.json()
      })
      .then((data) => {
        if (!cancelled) {
          setArticles(data.articles || [])
          setMeta(data.meta || null)
          setError(null)
        }
      })
      .catch((e) => {
        if (!cancelled) {
          console.error('[GeneralDiscoverPage] Error loading news:', e)
          setError(e.message || 'Failed to load news')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [topicParam])

  const heroTitle =
    activeFilter === 'topics'
      ? (selectedTopic || 'Topics')
      : activeFilter === 'top'
        ? 'Top'
        : 'For You'

  const uniqueSources = Array.from(
    new Map(
      articles
        .filter((a) => a.source)
        .map((a) => [a.source, { name: a.source, url: a.sourceUrl }])
    ).values()
  )
  const sourcesCount = uniqueSources.length
  const sourceChips = uniqueSources.slice(0, 10)

  const buildBlocks = (items: DiscoverArticle[]) => {
    const blocks: Array<
      | { type: 'widePair'; items: DiscoverArticle[] }
      | { type: 'grid'; items: DiscoverArticle[] }
    > = []

    let i = 0
    while (i < items.length) {
      const wide = items.slice(i, i + 2)
      if (wide.length) blocks.push({ type: 'widePair', items: wide })
      i += 2

      const grid = items.slice(i, i + 6)
      if (grid.length) blocks.push({ type: 'grid', items: grid })
      i += 6
    }

    return blocks
  }

  const blocks = buildBlocks(articles).slice(0, 6) // keep reasonable length; can paginate later

  const toggleBookmark = (id: string) => {
    setBookmarks((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const shareArticle = async (id: string, url: string, title: string) => {
    try {
      // Prefer native share if available.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const nav: any = navigator
      if (nav?.share) {
        await nav.share({ title, url })
        return
      }
    } catch {
      // fall back to clipboard
    }

    try {
      await navigator.clipboard.writeText(url)
      setCopiedId(id)
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500)
    } catch {
      // ignore
    }
  };

  const renderContent = () => {
    if (selectedArticle) {
      return (
        <GeneralDiscoverArticleView
          article={selectedArticle}
          onBack={() => setSelectedArticle(null)}
        />
      );
    }

    return (
      <>
        {meta?.provider === 'rss' && (meta?.warning || meta?.notice) && !error && (
          <div className="p-3 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 text-blue-800 dark:text-blue-200 text-xs mb-4">
            {meta.warning || meta.notice}
          </div>
        )}
        {error && (
          <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-200 text-sm mb-4">
            <div className="font-medium mb-1">{error}</div>
            {(notConfigured === true || /not configured|GNEWS_API_KEY/i.test(error)) ? (
              <div className="mt-2 text-xs opacity-80 space-y-1">
                <p>Add GNEWS_API_KEY to your environment for real news.</p>
                <p>
                  Get a free key at <a href="https://gnews.io" target="_blank" rel="noopener noreferrer" className="underline font-medium">gnews.io</a>.
                </p>
                <p className="text-xs opacity-70 mt-1">
                  Make sure to restart your server after adding the key to .env.local
                </p>
              </div>
            ) : /invalid api key/i.test(error) ? (
              <div className="mt-2 text-xs opacity-80 space-y-1">
                <p>Your GNEWS_API_KEY appears to be invalid or expired.</p>
                <p>
                  Check your key at <a href="https://gnews.io" target="_blank" rel="noopener noreferrer" className="underline font-medium">gnews.io</a> and update it in .env.local
                </p>
              </div>
            ) : /rate limit/i.test(error) ? (
              <div className="mt-2 text-xs opacity-80">
                <p>You've exceeded the API rate limit. Please try again in a few minutes.</p>
              </div>
            ) : (
              <div className="mt-2 text-xs opacity-80 space-y-1">
                <p>Unable to fetch news at this time.</p>
                <p>
                  If this persists, check your API key at <a href="https://gnews.io" target="_blank" rel="noopener noreferrer" className="underline font-medium">gnews.io</a>.
                </p>
              </div>
            )}
          </div>
        )}
        {loading && !error && (
          <div className="flex items-center justify-center py-12 text-gray-500 dark:text-gray-400">
            Loading news...
          </div>
        )}
        {!loading && !error && articles.length === 0 && (
          <div className="text-center py-12 text-gray-500 dark:text-gray-400 text-sm">
            No articles found for this topic.
          </div>
        )}
        {!loading && !error && articles.length > 0 && (
          <>
            <section className="mb-6">
              <div className="flex items-baseline justify-between mb-3">
                <div>
                  <h2 className="text-sm font-medium text-gray-900 dark:text-gray-100">
                    {heroTitle}
                  </h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {activeFilter === 'topics' && selectedTopic ? `Latest in ${selectedTopic}` : 'Today'}
                  </p>
                </div>
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  {articles.length} stories
                </div>
              </div>

              {/* Perplexity-style feed blocks: 2 wide rectangles, then square grid, repeat */}
              <div className="space-y-5">
                {blocks.map((block, idx) => {
                  if (block.type === 'widePair') {
                    return (
                      <div key={`wide-${idx}`} className="grid grid-cols-1 gap-4">
                        {block.items.map((card) => (
                          <div
                            key={card.id}
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.preventDefault();
                              setSelectedArticle(card);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedArticle(card);
                              }
                            }}
                            className="group rounded-2xl border border-gray-200/80 dark:border-gray-700/80 bg-white dark:bg-gray-800/50 hover:border-gray-300 dark:hover:border-gray-600 transition-colors overflow-hidden cursor-pointer"
                          >
                            <div className="flex flex-col sm:flex-row">
                              <div className="p-5 flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-3 mb-2">
                                  <h3 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-gray-100 leading-snug line-clamp-3">
                                    {card.title}
                                  </h3>
                                  <div className="flex items-center gap-1 flex-shrink-0">
                                    <button
                                      type="button"
                                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleBookmark(card.id); }}
                                      className={`p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 ${bookmarks[card.id] ? 'text-gray-900 dark:text-gray-100' : 'text-gray-600 dark:text-gray-400'}`}
                                      aria-label="Bookmark"
                                      title="Bookmark"
                                    >
                                      <FiBookmark className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); shareArticle(card.id, card.url, card.title); }}
                                      className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400"
                                      aria-label="Share"
                                      title={copiedId === card.id ? 'Copied' : 'Share'}
                                    >
                                      {copiedId === card.id ? <FiCheck className="w-4 h-4" /> : <FiShare2 className="w-4 h-4" />}
                                    </button>
                                  </div>
                                </div>

                                <p className="text-sm text-gray-600 dark:text-gray-400 mb-3 line-clamp-2">
                                  {card.description}
                                </p>

                                <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                                  <span className="truncate">{card.source}</span>
                                  <span className="flex-shrink-0">{card.timeAgo}</span>
                                </div>
                              </div>

                              <div className="sm:w-56 sm:flex-shrink-0">
                                {card.image ? (
                                  <img
                                    src={card.image}
                                    alt=""
                                    className="w-full h-44 sm:h-full object-cover"
                                    loading="lazy"
                                  />
                                ) : (
                                  <div className="w-full h-44 sm:h-full bg-gray-100 dark:bg-gray-800" />
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  }

                  return (
                    <div key={`grid-${idx}`} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {block.items.map((card) => (
                        <article
                          key={card.id}
                          className="group rounded-xl border border-gray-200/80 dark:border-gray-700/80 bg-white dark:bg-gray-800/50 hover:border-gray-300 dark:hover:border-gray-600 transition-colors overflow-hidden flex flex-col cursor-pointer"
                          onClick={(e) => {
                            e.preventDefault();
                            setSelectedArticle(card);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedArticle(card);
                            }
                          }}
                          tabIndex={0}
                        >
                          <div className="block flex-1 flex flex-col">
                            {card.image ? (
                              <img
                                src={card.image}
                                alt=""
                                className="w-full h-40 object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <div className="w-full h-40 bg-gray-100 dark:bg-gray-800" />
                            )}
                            <div className="p-4 flex-1 flex flex-col">
                              <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-1 line-clamp-2 group-hover:text-[#21808d]">
                                {card.title}
                              </h4>
                              <p className="text-sm text-gray-600 dark:text-gray-400 mb-2 line-clamp-2 flex-1">
                                {card.description}
                              </p>
                              <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-500">
                                <span className="truncate">{card.source}</span>
                                <span className="flex-shrink-0">{card.timeAgo}</span>
                              </div>
                            </div>
                          </div>
                          <div className="px-4 py-2 border-t border-gray-100 dark:border-gray-700/80 flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                            <span>{Math.max(1, Number(card.sourcesCount) || 1)} source{Math.max(1, Number(card.sourcesCount) || 1) === 1 ? '' : 's'}</span>
                            <button
                              type="button"
                              className={`p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 ${bookmarks[card.id] ? 'text-gray-900 dark:text-gray-100' : ''}`}
                              aria-label="Bookmark"
                              title="Bookmark"
                              onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleBookmark(card.id); }}
                            >
                              <FiBookmark className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
                              aria-label="Share"
                              title={copiedId === card.id ? 'Copied' : 'Share'}
                              onClick={(e) => { e.preventDefault(); e.stopPropagation(); shareArticle(card.id, card.url, card.title); }}
                            >
                              {copiedId === card.id ? <FiCheck className="w-3.5 h-3.5" /> : <FiShare2 className="w-3.5 h-3.5" />}
                            </button>
                            <button type="button" className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700" aria-label="Like">
                              <FiHeart className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 ml-auto" aria-label="More">
                              <FiMoreHorizontal className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  );
                })}
              </div>

              {/* Source chips row (Perplexity-style) */}
              {sourcesCount > 0 && (
                <div className="mt-4 flex items-center gap-2">
                  <span className="text-xs text-gray-500 dark:text-gray-400 flex-shrink-0">
                    {sourcesCount} source{sourcesCount === 1 ? '' : 's'}
                  </span>
                  <div className="flex-1 overflow-x-auto">
                    <div className="flex items-center gap-2 min-w-max pr-2">
                      {sourceChips.map((s) =>
                        s.url ? (
                          <a
                            key={s.name}
                            href={s.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-full border border-gray-200 dark:border-gray-700 text-xs text-gray-700 dark:text-gray-200 bg-white/60 dark:bg-gray-800/40 hover:bg-gray-100 dark:hover:bg-gray-700"
                          >
                            {s.name}
                          </a>
                        ) : (
                          <span
                            key={s.name}
                            className="px-2.5 py-1 rounded-full border border-gray-200 dark:border-gray-700 text-xs text-gray-700 dark:text-gray-200 bg-white/60 dark:bg-gray-800/40"
                          >
                            {s.name}
                          </span>
                        )
                      )}
                      {sourcesCount > sourceChips.length && (
                        <span className="px-2.5 py-1 rounded-full border border-gray-200 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-300 bg-white/40 dark:bg-gray-800/30">
                          +{sourcesCount - sourceChips.length}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>

          </>
        )}
      </>
    );
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#FCFCF9] dark:bg-[#1F2121]">
      <div className="flex-shrink-0 px-4 sm:px-6 py-4 border-b border-gray-200/60 dark:border-gray-800/60 bg-[#FCFCF9]/90 dark:bg-[#1F2121]/90 backdrop-blur supports-[backdrop-filter]:bg-[#FCFCF9]/80 supports-[backdrop-filter]:dark:bg-[#1F2121]/80 sticky top-0 z-40">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-4">
          Discover
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveFilter('for-you')}
            className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
              activeFilter === 'for-you'
                ? 'bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-gray-100'
                : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            For You
          </button>
          <button
            onClick={() => setActiveFilter('top')}
            className={`px-3 py-1.5 text-sm rounded-lg transition-colors flex items-center gap-1.5 ${
              activeFilter === 'top'
                ? 'bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-gray-100'
                : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            <FiStar className="w-3.5 h-3.5" />
            Top
          </button>
          <div className="relative">
            <button
              onClick={() => setTopicsOpen(!topicsOpen)}
              className={`px-3 py-1.5 text-sm rounded-lg transition-colors flex items-center gap-1.5 ${
                activeFilter === 'topics'
                  ? 'bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-gray-100'
                  : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              <FiGlobe className="w-3.5 h-3.5" />
              Topics
              {selectedTopic && (
                <span className="text-xs opacity-80"> · {selectedTopic}</span>
              )}
              <FiChevronDown className={`w-3.5 h-3.5 opacity-80 transition-transform ${topicsOpen ? 'rotate-180' : ''}`} />
            </button>
            {topicsOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setTopicsOpen(false)}
                />
                <div className="absolute left-0 top-full mt-1 py-1 w-56 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg z-20 overflow-hidden">
                  {TOPICS.map((t) => (
                    <button
                      key={t}
                      onClick={() => {
                        setActiveFilter('topics')
                        setSelectedTopic(t)
                        setTopicsOpen(false)
                      }}
                      className={`w-full text-left px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center justify-between ${
                        selectedTopic === t ? 'text-gray-900 dark:text-gray-100 font-medium' : 'text-gray-700 dark:text-gray-200'
                      }`}
                    >
                      {t}
                      {selectedTopic === t && <FiCheck className="w-4 h-4 opacity-80" />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
        <div className="max-w-4xl mx-auto">
          {renderContent()}
        </div>
      </div>
    </div>
  )
}
