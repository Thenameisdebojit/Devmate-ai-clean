'use client'

import { useState, useEffect } from 'react'
import { FiSearch, FiBell, FiStar } from 'react-icons/fi'
import DevmateLogoMark from '../DevmateLogoMark'
import ShareButton from '@/app/components/ShareButton'

const TABS = [
  { id: 'india', label: 'India Markets' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'earnings', label: 'Earnings' },
  { id: 'predictions', label: 'Predictions' },
  { id: 'screener', label: 'Screener' },
  { id: 'watchlist', label: 'Watchlist' },
] as const

interface IndexQuote {
  name: string
  symbol: string
  value: string
  change: string
  changePercent: number
  positive: boolean
}

interface WatchlistRow {
  name: string
  symbol: string
  ticker: string
  price: string
  change: string
  positive: boolean
}

interface MarketSummaryItem {
  id: string
  title: string
  url: string
  source: string
  publishedAt: string
  timeAgo: string
}

const MOCK_PREDICTIONS = [
  {
    title: 'Largest Company End of February?',
    options: ['NVIDIA 97.0%', 'Apple 2.0%', 'Alphabet 1.0%'],
    sources: 3,
    time: '7 hr ago',
  },
  {
    title: 'SOLV Energy IPO Closing Market Cap',
    options: ['5.4B+ 100.0%', '<3.8B <0.1%'],
    sources: 3,
    time: 'Feb 11, 2026',
  },
]

export default function GeneralFinancePage() {
  const [activeTab, setActiveTab] = useState<string>('india')
  const [searchQuery, setSearchQuery] = useState('')
  const [indices, setIndices] = useState<IndexQuote[]>([])
  const [watchlist, setWatchlist] = useState<WatchlistRow[]>([])
  const [marketSummary, setMarketSummary] = useState<MarketSummaryItem[]>([])
  const [summaryUpdatedAt, setSummaryUpdatedAt] = useState<string | null>(null)
  const [loadingIndices, setLoadingIndices] = useState(true)
  const [loadingWatchlist, setLoadingWatchlist] = useState(true)
  const [loadingSummary, setLoadingSummary] = useState(true)
  const [errorIndices, setErrorIndices] = useState<string | null>(null)
  const [errorWatchlist, setErrorWatchlist] = useState<string | null>(null)

  const inputPlaceholder =
    activeTab === 'crypto'
      ? 'Ask anything about crypto'
      : 'Ask anything about Indian markets'

  useEffect(() => {
    let cancelled = false
    setLoadingIndices(true)
    setErrorIndices(null)
    fetch('/api/finance/indices')
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.indices) setIndices(data.indices)
        if (!cancelled && data.error) setErrorIndices(data.error)
      })
      .catch(() => { if (!cancelled) setErrorIndices('Failed to load indices') })
      .finally(() => { if (!cancelled) setLoadingIndices(false) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoadingWatchlist(true)
    setErrorWatchlist(null)
    fetch('/api/finance/watchlist')
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.watchlist) setWatchlist(data.watchlist)
        if (!cancelled && data.error) setErrorWatchlist(data.error)
      })
      .catch(() => { if (!cancelled) setErrorWatchlist('Failed to load watchlist') })
      .finally(() => { if (!cancelled) setLoadingWatchlist(false) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoadingSummary(true)
    fetch('/api/finance/market-summary')
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.items) setMarketSummary(data.items)
        if (!cancelled && data.updatedAt) setSummaryUpdatedAt(data.updatedAt)
      })
      .finally(() => { if (!cancelled) setLoadingSummary(false) })
    return () => { cancelled = true }
  }, [])

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#FCFCF9] dark:bg-[#1F2121]">
      {/* Header */}
      <div className="flex-shrink-0 px-4 sm:px-6 py-4 border-b border-gray-200/60 dark:border-gray-800/60">
        <div className="flex items-center justify-between gap-4 flex-wrap mb-4">
          <div className="flex items-center gap-2">
            <DevmateLogoMark size="sm" />
            <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
              Devmate Finance
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors">
              <FiBell className="w-4 h-4" />
              Price Alert
            </button>
            <ShareButton onClick={() => {}} />
          </div>
        </div>
        <div className="relative max-w-xl">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search for stocks, crypto, and more..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 text-sm bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#21808d]/30 text-gray-900 dark:text-gray-100"
          />
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 mt-4 overflow-x-auto pb-1">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2 text-sm font-medium rounded-lg whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-gray-100'
                  : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
        {/* Key indices */}
        <section className="mb-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {loadingIndices && (
              <div className="col-span-2 lg:col-span-4 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                Loading indices...
              </div>
            )}
            {errorIndices && !loadingIndices && (
              <div className="col-span-2 lg:col-span-4 py-4 px-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-200 text-sm">
                {errorIndices}
              </div>
            )}
            {!loadingIndices && indices.length > 0 && indices.map((idx) => (
              <div
                key={idx.name}
                className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50"
              >
                <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  {idx.name}
                </p>
                <p className="text-lg font-semibold text-gray-900 dark:text-gray-100 mt-0.5">
                  {idx.value}
                </p>
                <p
                  className={`text-sm font-medium mt-0.5 ${
                    idx.positive
                      ? 'text-green-600 dark:text-green-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {idx.change}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Market Summary */}
        <section className="mb-6">
          <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
            Market Summary
            {summaryUpdatedAt && (
              <span className="ml-2 text-xs font-normal text-gray-500 dark:text-gray-400">
                Updated {new Date(summaryUpdatedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
              </span>
            )}
          </h2>
          <div className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50">
            {loadingSummary && (
              <p className="text-sm text-gray-500 dark:text-gray-400">Loading...</p>
            )}
            {!loadingSummary && marketSummary.length === 0 && (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                No market news available. Set GNEWS_API_KEY for finance headlines.
              </p>
            )}
            {!loadingSummary && marketSummary.length > 0 && (
              <ul className="space-y-2">
                {marketSummary.map((item) => (
                  <li key={item.id}>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-gray-700 dark:text-gray-300 hover:text-[#21808d] dark:hover:text-[#21808d] block py-0.5"
                    >
                      {item.title}
                    </a>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {item.source} · {item.timeAgo}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Create Watchlist */}
          <section className="lg:col-span-2">
            <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
              Create Watchlist
            </h2>
            {loadingWatchlist && (
              <p className="text-sm text-gray-500 dark:text-gray-400 py-4">Loading watchlist...</p>
            )}
            {errorWatchlist && !loadingWatchlist && (
              <p className="text-sm text-amber-600 dark:text-amber-400 py-2">{errorWatchlist}</p>
            )}
            <ul className="space-y-2">
              {!loadingWatchlist && watchlist.map((row) => (
                <li
                  key={row.symbol}
                  className="flex items-center justify-between p-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50 hover:border-gray-300 dark:hover:border-gray-600 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <button className="p-0.5 text-gray-400 hover:text-amber-500 transition-colors">
                      <FiStar className="w-4 h-4" />
                    </button>
                    <div>
                      <p className="font-medium text-gray-900 dark:text-gray-100 text-sm truncate max-w-[180px]">
                        {row.name}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {row.ticker}
                      </p>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="font-medium text-gray-900 dark:text-gray-100 text-sm">
                      {row.price}
                    </p>
                    <p
                      className={`text-xs font-medium ${
                        row.positive
                          ? 'text-green-600 dark:text-green-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {row.change}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Prediction Markets */}
          <section>
            <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
              Prediction Markets
            </h2>
            <div className="space-y-3">
              {MOCK_PREDICTIONS.map((p, i) => (
                <div
                  key={i}
                  className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50"
                >
                  <p className="font-medium text-gray-900 dark:text-gray-100 text-sm mb-2">
                    {p.title}
                  </p>
                  <div className="flex flex-wrap gap-2 text-xs text-gray-600 dark:text-gray-400">
                    {p.options.map((opt, j) => (
                      <span key={j}>{opt}</span>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-500 mt-2">
                    {p.sources} sources · {p.time}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Bottom input */}
      <div className="flex-shrink-0 px-4 sm:px-6 py-4 border-t border-gray-200/60 dark:border-gray-800/60 bg-[#FCFCF9] dark:bg-[#1F2121]">
        <div className="max-w-2xl mx-auto flex items-center gap-2 px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50">
          <button className="w-9 h-9 rounded-lg flex items-center justify-center text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
            <span className="text-lg font-medium">+</span>
          </button>
          <input
            type="text"
            placeholder={inputPlaceholder}
            className="flex-1 bg-transparent text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none"
          />
          <button className="w-9 h-9 rounded-lg flex items-center justify-center text-[#21808d] hover:bg-[#21808d]/10 transition-colors">
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 19V5m0 0l-4 4m4-4l4 4"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}
