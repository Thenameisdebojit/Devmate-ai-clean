'use client'

import { useCallback, useEffect, useState } from 'react'
import { KREResponse } from '@/lib/kre/types'
import { BuiltContext } from '@/lib/kre/context/types'
import KREAnswerDisplay from './KREAnswerDisplay'
import SourceCardsList from './SourceCardsList'
import { useChatStore } from '@/app/store/useChatStore'

interface Article {
  id: string
  title: string
  description: string
  url: string
  image?: string
  source: string
  publishedAt: string
  timeAgo: string
}

interface GeneralDiscoverArticleViewProps {
  article: Article
  onBack: () => void
}

export default function GeneralDiscoverArticleView({
  article,
  onBack,
}: GeneralDiscoverArticleViewProps) {
  const [isSearching, setIsSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<KREResponse | null>(null)
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const { selectedModel, getThinkingEnabled } = useChatStore()

  const buildQuestion = useCallback(
    (custom?: string) => {
      if (custom && custom.trim()) return custom.trim()
      return `Explain and analyze this news article in depth and list key takeaways.

Title: ${article.title}
Source: ${article.source}
URL: ${article.url}

Start with a concise summary, then provide context, key points, and implications.`
    },
    [article.title, article.source, article.url]
  )

  const ensureConversation = useCallback(
    async (initialTitle: string): Promise<string | null> => {
      if (conversationId) return conversationId
      try {
        const res = await fetch('/api/kre/conversation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: initialTitle }),
        })
        const data = await res.json()
        if (!res.ok) {
          console.error('[DiscoverArticleView] Failed to create conversation:', data.error)
          return null
        }
        const id = data.conversationId as string
        setConversationId(id)
        return id
      } catch (err) {
        console.error('[DiscoverArticleView] Error creating conversation:', err)
        return null
      }
    },
    [conversationId, article.title]
  )

  const runSearch = useCallback(
    async (question: string) => {
      const q = buildQuestion(question)
      setIsSearching(true)
      setError(null)

      try {
        const convId = await ensureConversation(article.title)
        const response = await fetch('/api/kre/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: q,
            domain: 'general',
            format: 'all',
            scope: 'all',
            conversationId: convId || undefined,
            mode: 'practice',
            modelPreference: selectedModel,
            thinkingEnabled: !!getThinkingEnabled(),
          }),
        })

        let data: any = null
        try {
          data = await response.json()
        } catch (jsonError: any) {
          console.error('[DiscoverArticleView] Failed to parse JSON response:', jsonError)
          throw new Error('Invalid response from server. Please try again.')
        }

        if (!response.ok) {
          const message = data?.error || data?.message || `Failed to analyze article (status ${response.status})`
          throw new Error(message)
        }

        setResult(data as KREResponse)
      } catch (err: any) {
        console.error('[DiscoverArticleView] Unhandled error:', err)
        const message =
          typeof err?.message === 'string' && err.message.length > 0
            ? err.message
            : 'Analysis failed due to an unknown error.'
        setError(message)
      } finally {
        setIsSearching(false)
      }
    },
    [article.title, buildQuestion, ensureConversation, selectedModel, getThinkingEnabled]
  )

  // Auto-run for the article on first mount / when article changes
  useEffect(() => {
    runSearch('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [article.id])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return
    await runSearch(input)
    setInput('')
  }

  const context = (result?.context as BuiltContext | undefined) || undefined

  return (
    <div className="pb-8">
      {/* Breadcrumb */}
      <div className="mb-4 flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 text-[#21808d] hover:underline"
        >
          <span>Discover</span>
        </button>
        <span>/</span>
        <span className="truncate max-w-[70%] text-gray-700 dark:text-gray-200">
          {article.title}
        </span>
      </div>

      {/* Article header */}
      <div className="mb-6">
        <h1 className="text-xl sm:text-2xl font-semibold text-gray-900 dark:text-gray-100 mb-2">
          {article.title}
        </h1>
        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-3">
          <span>{article.source}</span>
          <span>•</span>
          <span>{article.timeAgo}</span>
        </div>
        {article.image && (
          <div className="rounded-2xl overflow-hidden border border-gray-200/60 dark:border-gray-800/60 mb-4">
            <img
              src={article.image}
              alt=""
              className="w-full max-h-72 object-cover"
              loading="lazy"
            />
          </div>
        )}
        {article.description && (
          <p className="text-sm text-gray-700 dark:text-gray-300 mb-2">
            {article.description}
          </p>
        )}
        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-[#21808d] hover:underline"
        >
          Open original article
        </a>
      </div>

      {/* AI analysis */}
      <div className="mb-6">
        {isSearching && !result && !error && (
          <div className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
            Searching sources...
          </div>
        )}
        {error && (
          <div className="p-4 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-200 text-sm mb-4">
            <div className="font-medium mb-1">Unable to load analysis</div>
            <p className="text-xs opacity-80 mb-2">{error}</p>
            <button
              type="button"
              onClick={() => runSearch('')}
              className="px-3 py-1.5 text-xs rounded-md bg-[#21808d] text-white hover:bg-[#1C6D77] transition-colors"
            >
              Retry
            </button>
          </div>
        )}
        {result && result.answer && result.answer.answer && (
          <div className="mb-6">
            <KREAnswerDisplay
              answer={result.answer}
              query={article.title}
              answerId={(result as { answerId?: string }).answerId}
              onCitationClick={() => {}}
            />
          </div>
        )}

        {result && result.answer?.citations && result.answer.citations.length > 0 && (
          <div className="mt-4 pt-4 border-t border-gray-200/60 dark:border-gray-800/60">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">
              Sources ({result.answer.citations.length})
            </h3>
            <SourceCardsList
              citations={result.answer.citations}
              context={context}
              selectedIndex={null}
            />
          </div>
        )}
      </div>

      {/* Follow-up input */}
      <form onSubmit={handleSubmit} className="mt-6 border-t border-gray-200/60 dark:border-gray-800/60 pt-4">
        <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-2">
          Ask a follow-up question about this article
        </label>
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={2}
            placeholder="Ask a follow-up question..."
            className="flex-1 resize-none rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-[#21808d] focus:border-transparent"
          />
          <button
            type="submit"
            disabled={!input.trim() || isSearching}
            className="px-4 py-2 rounded-xl bg-[#21808d] text-white text-sm font-medium hover:bg-[#1C6D77] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  )
}

