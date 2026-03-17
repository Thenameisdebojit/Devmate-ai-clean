'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FiMenu, FiX, FiMoreHorizontal } from 'react-icons/fi'
import { motion, AnimatePresence } from 'framer-motion'
import DevmateLogoMark from '../DevmateLogoMark'
import PushpinIcon from '../PushpinIcon'
import type { GeneralNavItemKey } from '../GeneralNavRail'

function formatTimeAgo(date: Date): string {
  const now = new Date()
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000)
  
  if (diffInSeconds < 60) return 'just now'
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`
  if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`
  
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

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
  response?: any
  timestamp: string
}

interface GeneralHistorySidebarProps {
  activeConversationId: string | null
  onSelectConversation: (conversationId: string | null, messages?: ConversationMessage[]) => void
  onNewConversation: () => Promise<string | null>
  activeItem: GeneralNavItemKey
  isOpen: boolean
  pinned: boolean
  onPinnedChange: (pinned: boolean) => void
}

export default function GeneralHistorySidebar({
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  activeItem,
  isOpen,
  pinned,
  onPinnedChange,
}: GeneralHistorySidebarProps) {
  const router = useRouter()
  const [conversations, setConversations] = useState<KREConversationSummary[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isMobileOpen, setIsMobileOpen] = useState(false)
  const [threadMenuOpen, setThreadMenuOpen] = useState<string | null>(null)
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null)
  const [threadRenameValue, setThreadRenameValue] = useState('')

  const loadConversations = async () => {
    try {
      setIsLoading(true)
      setError(null)
      const res = await fetch('/api/kre/conversation?limit=50')
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load conversations')
      }
      setConversations(data.conversations || [])
    } catch (err: any) {
      console.error('[GeneralHistorySidebar] Failed to load conversations:', err)
      setError(err.message || 'Failed to load conversations')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadConversations()
  }, [])

  // Close thread menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (threadMenuOpen) {
        setThreadMenuOpen(null)
      }
    }

    if (threadMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [threadMenuOpen])

  const sectionLabelMap: Record<GeneralNavItemKey, string> = {
    history: 'History',
    discover: 'Discover',
    spaces: 'Spaces',
    finance: 'Finance',
    travel: 'Travel',
    academic: 'Academic',
    sports: 'Sports',
    patents: 'Patents',
  }

  // When neither open nor pinned, render nothing (handled by AnimatePresence in shell)
  if (!isOpen && !pinned) {
    return null
  }

  return (
    <>
      {/* Mobile Toggle Button */}
      <button
        onClick={() => setIsMobileOpen(!isMobileOpen)}
        className="lg:hidden fixed top-4 left-4 z-50 p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-lg"
      >
        {isMobileOpen ? <FiX className="w-5 h-5" /> : <FiMenu className="w-5 h-5" />}
      </button>

      {/* Mobile Overlay */}
      {isMobileOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/50 z-40"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      <motion.aside
        initial={{ x: -16, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: -16, opacity: 0 }}
        transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
        className={`
          hidden lg:flex flex-col bg-[#FCFCF9] dark:bg-[#1F2121] border-r border-gray-200/30 dark:border-gray-800/30
          fixed inset-y-0 left-16 w-72 z-40 shadow-xl
        `}
      >
        {/* Header: Perplexity-style section heading + dark outline pin */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200/60 dark:border-gray-800/60">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <DevmateLogoMark size="sm" />
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 truncate">
              {sectionLabelMap[activeItem]}
            </h2>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={() => onPinnedChange(!pinned)}
              className={`p-1.5 rounded-lg border text-xs flex items-center gap-1 transition-colors ${
                pinned
                  ? 'bg-[#21808d]/10 border-[#21808d]/50 text-[#21808d]'
                  : 'border-gray-400 dark:border-gray-500 text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
              title={pinned ? 'Unpin sidebar' : 'Pin sidebar'}
            >
              <PushpinIcon size={14} className="text-current" />
              <span className="hidden md:inline">{pinned ? 'Pinned' : 'Pin'}</span>
            </button>
          </div>
        </div>

        {/* Section content */}
        <div className="flex-1 overflow-y-auto px-3 pb-4">
          {activeItem === 'history' ? (
            <>
              {isLoading && conversations.length === 0 && (
                <div className="px-2 py-3 text-xs text-gray-500 dark:text-gray-400 text-center">
                  Loading...
                </div>
              )}

              {error && (
                <div className="px-2 py-3 text-xs text-red-500 dark:text-red-400 text-center">
                  {error}
                </div>
              )}

              {!isLoading && conversations.length === 0 && !error && (
                <div className="px-2 py-3 text-xs text-gray-500 dark:text-gray-400 text-center">
                  No conversations yet. Start a new chat to see it here.
                </div>
              )}

              <div className="space-y-0.5">
                {conversations.map((conv) => {
                  const isActiveConv = conv.conversationId === activeConversationId
                  const updated = new Date(conv.updatedAt || conv.createdAt)
                  const timeAgo = formatTimeAgo(updated)
                  const isMenuOpen = threadMenuOpen === conv.conversationId
                  const isEditing = editingThreadId === conv.conversationId

                  return (
                    <div
                      key={conv.conversationId}
                      className={`group relative flex items-center gap-2 ${
                        isActiveConv
                          ? 'text-gray-900 dark:text-gray-100 bg-gray-100/50 dark:bg-gray-800/50'
                          : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100/50 dark:hover:bg-gray-800/30'
                      } rounded-lg transition-colors`}
                      style={isActiveConv ? { borderLeft: '3px solid #21808d' } : {}}
                    >
                      <button
                        onClick={async () => {
                          setIsMobileOpen(false)
                          setThreadMenuOpen(null)
                          // Load conversation messages
                          try {
                            const res = await fetch(`/api/kre/conversation/${conv.conversationId}`)
                            const data = await res.json()
                            if (res.ok && data.conversation) {
                              onSelectConversation(conv.conversationId, data.conversation.messages || [])
                            } else {
                              onSelectConversation(conv.conversationId, [])
                            }
                          } catch (err) {
                            console.error('[GeneralHistorySidebar] Failed to load conversation:', err)
                            onSelectConversation(conv.conversationId, [])
                          }
                        }}
                        className="flex-1 flex items-center gap-2 px-3 py-2.5 text-left"
                      >
                        {/* Conversation Icon */}
                        <div className="flex-shrink-0 w-6 h-6 rounded bg-gray-200 dark:bg-gray-700 flex items-center justify-center">
                          <svg className="w-3 h-3 text-gray-600 dark:text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                          </svg>
                        </div>
                        <div className="flex-1 min-w-0">
                          {isEditing ? (
                            <input
                              type="text"
                              value={threadRenameValue}
                              onChange={(e) => setThreadRenameValue(e.target.value)}
                              onBlur={async () => {
                                if (threadRenameValue.trim() && threadRenameValue !== conv.title) {
                                  try {
                                    await fetch(`/api/kre/conversation/${conv.conversationId}`, {
                                      method: 'PATCH',
                                      headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify({ title: threadRenameValue.trim() }),
                                    })
                                    await loadConversations()
                                  } catch (err) {
                                    console.error('[GeneralHistorySidebar] Failed to rename conversation:', err)
                                  }
                                }
                                setEditingThreadId(null)
                                setThreadRenameValue('')
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.currentTarget.blur()
                                } else if (e.key === 'Escape') {
                                  setEditingThreadId(null)
                                  setThreadRenameValue('')
                                }
                              }}
                              autoFocus
                              className="w-full text-sm font-medium bg-transparent border border-[#21808d] rounded px-2 py-1 focus:outline-none"
                              onClick={(e) => e.stopPropagation()}
                            />
                          ) : (
                            <>
                              <div className="text-sm font-medium truncate mb-0.5">
                                {conv.title || 'New Conversation'}
                              </div>
                              <div className="text-xs text-gray-500 dark:text-gray-400 truncate">
                                {timeAgo}
                              </div>
                            </>
                          )}
                        </div>
                      </button>
                      
                      {/* Three Dots Menu Button */}
                      {!isEditing && (
                        <div className="relative flex-shrink-0">
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              setThreadMenuOpen(isMenuOpen ? null : conv.conversationId)
                            }}
                            className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 opacity-0 group-hover:opacity-100 transition-opacity"
                            title="More options"
                          >
                            <FiMoreHorizontal className="w-4 h-4" />
                          </button>

                          {/* Thread Menu Dropdown */}
                          {isMenuOpen && (
                            <div className="absolute right-0 top-full mt-1 w-48 bg-white dark:bg-gray-900 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 z-50 overflow-hidden">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setEditingThreadId(conv.conversationId)
                                  setThreadRenameValue(conv.title || 'New Conversation')
                                  setThreadMenuOpen(null)
                                }}
                                className="w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
                              >
                                Rename
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  // TODO: Implement pin functionality
                                  setThreadMenuOpen(null)
                                }}
                                className="w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
                              >
                                Pin
                              </button>
                              <button
                                onClick={async (e) => {
                                  e.stopPropagation()
                                  if (confirm('Are you sure you want to delete this conversation?')) {
                                    try {
                                      await fetch(`/api/kre/conversation/${conv.conversationId}`, {
                                        method: 'DELETE',
                                      })
                                      await loadConversations()
                                      if (activeConversationId === conv.conversationId) {
                                        onSelectConversation(null, [])
                                      }
                                    } catch (err) {
                                      console.error('[GeneralHistorySidebar] Failed to delete conversation:', err)
                                    }
                                  }
                                  setThreadMenuOpen(null)
                                }}
                                className="w-full text-left px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          ) : activeItem === 'discover' ? (
            <div className="px-1 pt-3 space-y-1">
              <div className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">
                Discover
              </div>
              {['For You', 'Top', 'Tech & Science', 'Business', 'Arts & Culture', 'Sports', 'Entertainment'].map(
                (label) => (
                  <button
                    key={label}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800/60"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-gray-400 dark:bg-gray-500" />
                    <span>{label}</span>
                  </button>
                )
              )}
            </div>
          ) : activeItem === 'spaces' ? (
            <div className="px-1 pt-3 space-y-4">
              <div>
                <div className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">
                  Spaces
                </div>
                <button className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800/60">
                  <span className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-gray-400 dark:bg-gray-500" />
                    Templates
                  </span>
                </button>
                <button className="mt-1 w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800/60">
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full border border-gray-400 dark:border-gray-500 flex items-center justify-center text-xs">
                      +
                    </span>
                    Create new Space
                  </span>
                </button>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
                    Private
                  </span>
                  <button className="text-xs text-[#21808d] hover:underline">+</button>
                </div>
                <div className="space-y-1">
                  {['New Space', 'New Space', 'New Space'].map((label, idx) => (
                    <button
                      key={`${label}-${idx}`}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800/60"
                    >
                      <span className="w-4 h-4 rounded border border-gray-400 dark:border-gray-600 flex items-center justify-center text-[10px]">
                        ▢
                      </span>
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : activeItem === 'finance' ? (
            <div className="px-1 pt-3 space-y-1">
              <div className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">
                Finance
              </div>
              {['US Markets', 'Crypto', 'Earnings', 'Predictions', 'Screener', 'Politicians', 'Watchlist'].map(
                (label) => (
                  <button
                    key={label}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800/60"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-gray-400 dark:bg-gray-500" />
                    <span>{label}</span>
                  </button>
                )
              )}
            </div>
          ) : (
            <div className="px-2 pt-3 text-xs text-gray-500 dark:text-gray-400">
              <p className="mb-1">
                {sectionLabelMap[activeItem]} section coming soon. Use History or Discover while we build this
                experience.
              </p>
            </div>
          )}
        </div>

      </motion.aside>
    </>
  )
}