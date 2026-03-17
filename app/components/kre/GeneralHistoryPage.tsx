'use client'

import { useEffect, useState } from 'react'
import { FiMessageSquare, FiPlus, FiSearch } from 'react-icons/fi'
interface KREConversationSummary {
  conversationId: string
  title: string
  messageCount: number
  createdAt: string
  updatedAt: string
}

interface ConversationMessage {
  role: 'user' | 'assistant'
  query?: string
  answer?: string
  response?: unknown
  timestamp: string
}

function formatTimeAgo(date: Date): string {
  const now = new Date()
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000)
  if (diffInSeconds < 60) return 'just now'
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`
  if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

interface GeneralHistoryPageProps {
  activeConversationId: string | null
  onSelectConversation: (conversationId: string | null, messages?: ConversationMessage[]) => void
  onNewConversation: () => Promise<string | null>
}

export default function GeneralHistoryPage({
  activeConversationId,
  onSelectConversation,
  onNewConversation,
}: GeneralHistoryPageProps) {
  const [conversations, setConversations] = useState<KREConversationSummary[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  const loadConversations = async () => {
    try {
      setIsLoading(true)
      setError(null)
      const res = await fetch('/api/kre/conversation?limit=50')
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to load conversations')
      setConversations(data.conversations || [])
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load conversations')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadConversations()
  }, [])

  const filtered = searchQuery.trim()
    ? conversations.filter(
        (c) =>
          (c.title || '').toLowerCase().includes(searchQuery.toLowerCase())
      )
    : conversations

  const handleNewThread = async () => {
    const id = await onNewConversation()
    if (id) {
      await loadConversations()
      onSelectConversation(id, [])
    }
  }

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#FCFCF9] dark:bg-[#1F2121]">
      <div className="flex-shrink-0 px-4 sm:px-6 py-4 border-b border-gray-200/60 dark:border-gray-800/60">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
            History
          </h1>
          <button
            onClick={handleNewThread}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors"
          >
            <FiPlus className="w-4 h-4" />
            New Thread
          </button>
        </div>
        <div className="relative">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search your threads..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#21808d]/30 text-gray-900 dark:text-gray-100"
          />
        </div>
        <div className="flex items-center gap-2 mt-3 text-xs text-gray-500 dark:text-gray-400">
          <span>Sort: Newest</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
        {error && (
          <p className="text-sm text-red-500 dark:text-red-400 py-4">{error}</p>
        )}
        {isLoading && conversations.length === 0 && (
          <p className="text-sm text-gray-500 dark:text-gray-400 py-4">
            Loading...
          </p>
        )}
        {!isLoading && filtered.length === 0 && !error && (
          <p className="text-sm text-gray-500 dark:text-gray-400 py-4">
            No conversations yet. Start a new chat from the rail or home.
          </p>
        )}
        <ul className="space-y-1">
          {filtered.map((conv) => {
            const isActive = conv.conversationId === activeConversationId
            const updated = new Date(conv.updatedAt || conv.createdAt)
            return (
              <li key={conv.conversationId}>
                <button
                  onClick={async () => {
                    try {
                      const res = await fetch(
                        `/api/kre/conversation/${conv.conversationId}`
                      )
                      const data = await res.json()
                      const messages =
                        res.ok && data.conversation
                          ? data.conversation.messages || []
                          : []
                      onSelectConversation(conv.conversationId, messages)
                    } catch {
                      onSelectConversation(conv.conversationId, [])
                    }
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                    isActive
                      ? 'bg-[#21808d]/10 dark:bg-[#21808d]/20 text-gray-900 dark:text-gray-100'
                      : 'hover:bg-gray-100/80 dark:hover:bg-gray-800/80 text-gray-700 dark:text-gray-300'
                  }`}
                >
                  <FiMessageSquare
                    className={`w-4 h-4 flex-shrink-0 ${
                      isActive ? 'text-[#21808d]' : 'text-gray-400'
                    }`}
                  />
                  <span className="flex-1 truncate text-sm">
                    {conv.title || 'New Conversation'}
                  </span>
                  <span className="text-xs text-gray-400 flex-shrink-0">
                    {formatTimeAgo(updated)}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
