/**
 * KRE Search Panel
 * Complete search interface for General domain with all Trust UX components
 */

'use client'

import React, { useState, useCallback, useEffect, useMemo } from 'react'
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion'
import KREQueryInput from './KREQueryInput'
import { SearchScope } from './SearchScopeSelector'
import KREAnswerDisplay from './KREAnswerDisplay'
import SourceCardsList from './SourceCardsList'
import ConfidenceBar from './ConfidenceBar'
import SearchControls from './SearchControls'
import PerplexityTabs, { TabType } from './PerplexityTabs'
import LinksView, { extractWebLinks, LinkResult } from './LinksView'
import ImagesView, { extractImages, ImageDisplayItem } from './ImagesView'
import GeneralModeTabs, { GeneralAnswerMode, MODES as MODE_OPTIONS } from './GeneralModeTabs'
import KREModelSelector from './KREModelSelector'
import GeneralConnectorsMenu from './GeneralConnectorsMenu'
import GeneralTopBar from './GeneralTopBar'
import GeneralHeroState from './GeneralHeroState'
import ShareModal from '@/app/components/ShareModal'
import NewProjectModal from '@/app/components/NewProjectModal'
import StartGroupChatModal from '@/app/components/StartGroupChatModal'
import toast from 'react-hot-toast'
import GeneralInputComposer from './GeneralInputComposer'
import ConversationThread from './ConversationThread'
import SearchErrorState from './SearchErrorState'
import { KREResponse } from '@/lib/kre/types'
import { BuiltContext } from '@/lib/kre/context/types'
import { useChatStore } from '@/app/store/useChatStore'
import { useParams } from 'next/navigation'

interface ConversationMessage {
  role: 'user' | 'assistant'
  query?: string
  answer?: string
  response?: any
  timestamp: string
}

interface KRESearchPanelProps {
  conversationId?: string
  onConversationChange?: (conversationId: string | null, messages?: ConversationMessage[]) => void
  conversationMessages?: ConversationMessage[]
  /** Optional initial question to auto-run once (e.g. from a clicked news article). */
  initialQuestion?: string
  onOpenAuth?: () => void
}

export default function KRESearchPanel({
  conversationId,
  onConversationChange,
  conversationMessages = [],
  initialQuestion,
  onOpenAuth,
}: KRESearchPanelProps) {
  const params = useParams()
  const domainId = params.domain as string
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<SearchScope>('all')
  const [isSearching, setIsSearching] = useState(false)
  const [result, setResult] = useState<KREResponse | null>(null)
  const [previousResult, setPreviousResult] = useState<KREResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [expandedSources, setExpandedSources] = useState(false)
  const [selectedCitationIndex, setSelectedCitationIndex] = useState<number | null>(null)
  const [isUpdating, setIsUpdating] = useState(false)
  const [activeTab, setActiveTab] = useState<TabType>('answer')
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    conversationId || null
  )
  const [answerMode, setAnswerMode] = useState<GeneralAnswerMode | null>(null)
  const [uploadedContext, setUploadedContext] = useState<
    Array<{ name: string; type: string; content: string }>
  >([])
  const [conversationHistory, setConversationHistory] = useState<ConversationMessage[]>(conversationMessages)
  const [showShareModal, setShowShareModal] = useState(false)
  const [showNewProjectModal, setShowNewProjectModal] = useState(false)
  const [showStartGroupChatModal, setShowStartGroupChatModal] = useState(false)
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null)
  const [ragPhase, setRagPhase] = useState<'idle' | 'thinking' | 'searching' | 'reviewing' | 'done'>('idle')
  const [searchQueries, setSearchQueries] = useState<string[]>([])
  const [reviewingSources, setReviewingSources] = useState<Array<{ title: string; url?: string; snippet?: string; source?: string }>>([])
  const { selectedModel, getThinkingEnabled } = useChatStore()

  const hasActiveSession = !!(activeConversationId && (conversationHistory.length > 0 || !!result))

  // Update conversation history when messages are provided
  useEffect(() => {
    if (conversationMessages && conversationMessages.length > 0) {
      setConversationHistory(conversationMessages)
    } else if (!conversationId) {
      setConversationHistory([])
    }
  }, [conversationMessages, conversationId])

  // Keep local state in sync if parent changes conversationId
  useEffect(() => {
    if (conversationId && conversationId !== activeConversationId) {
      setActiveConversationId(conversationId)
    }
    if (!conversationId && activeConversationId) {
      setActiveConversationId(null)
    }
  }, [conversationId, activeConversationId])

  // #region agent log
  useEffect(() => {
    if (typeof window === 'undefined') return
    fetch('http://127.0.0.1:7242/ingest/fe742378-fb51-48f7-9ab2-5f48302b4b88', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        location: 'KRESearchPanel.tsx:34',
        message: 'Component mounted',
        data: { conversationId },
        timestamp: Date.now(),
      }),
    }).catch(() => {})
  }, [conversationId])
  // #endregion

  // Extract web links and images for tabs
  const webLinks: LinkResult[] = useMemo(() => {
    if (!result) return []
    return extractWebLinks(result.chunks || [], result.context?.citations)
  }, [result])
  
  const images: ImageDisplayItem[] = useMemo(() => {
    if (!result) return []
    return extractImages((result as any).multimodal?.images, result.chunks || [])
  }, [result])

  const ensureConversation = useCallback(
    async (initialTitle: string): Promise<string | null> => {
      // If we already have a conversation, reuse it
      if (activeConversationId) return activeConversationId
      try {
        const res = await fetch('/api/kre/conversation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ title: initialTitle }),
        })
        const data = await res.json()
        if (!res.ok) {
          console.error('[KRESearchPanel] Failed to create conversation:', data.error)
          return null
        }
        const newId = data.conversationId as string
        setActiveConversationId(newId)
        if (onConversationChange) {
          onConversationChange(newId)
        }
        return newId
      } catch (error) {
        console.error('[KRESearchPanel] Error creating conversation:', error)
        return null
      }
    },
    [activeConversationId, onConversationChange]
  )

  const handleSearch = useCallback(async (searchQuery: string, searchScope: SearchScope) => {
    if (!searchQuery.trim() && uploadedContext.length === 0) {
      setError('Please enter a search query or upload files')
      return
    }

    setIsSearching(true)
    setIsUpdating(!!result) // Set updating if we have a previous result
    setError(null)
    setRagPhase('thinking')
    setSearchQueries([])
    setReviewingSources([])
    setActiveTab('answer') // Reset to answer tab on new search
    // Add user message immediately so mode cards hide and chatbox shows
    setConversationHistory((prev) => {
      const last = prev[prev.length - 1]
      if (last?.role === 'user' && last?.query === searchQuery) return prev
      return [...prev, { role: 'user', query: searchQuery, timestamp: new Date().toISOString() }]
    })
    // Preserve previous result for animation
    if (result) {
      setPreviousResult(result)
    }
    setQuery(searchQuery)
    setScope(searchScope)

    try {
      console.log('[KRE Search] Starting search', {
        query: searchQuery,
        scope: searchScope,
        mode: answerMode,
        model: selectedModel,
      })
      // Ensure we have a conversation for multi-turn context
      const convId = await ensureConversation(searchQuery)

      // Map scope to API format
      // For now, KRE handles all sources, scope can be used for filtering in future
      const response = await fetch('/api/kre/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          query: searchQuery,
          domain: 'general',
          format: 'all', // Get all formats
          scope: searchScope, // Pass scope to API
          conversationId: convId || undefined,
          mode: answerMode ?? 'practice',
          modelPreference: selectedModel,
          uploadedContext: uploadedContext.length > 0 ? uploadedContext : undefined,
          thinkingEnabled: !!getThinkingEnabled(),
        }),
      })

      const contentType = response.headers.get('content-type') || ''
      let data: any = null
      if (contentType.includes('application/json')) {
        try {
          data = await response.json()
        } catch (jsonError: any) {
          console.error('[KRE Search] Failed to parse JSON response:', jsonError)
          throw new Error('Invalid response from server. Please try again.')
        }
      } else {
        const text = await response.text()
        console.error('[KRE Search] Non-JSON response:', { status: response.status, preview: text.slice(0, 200) })
        if (!response.ok) {
          throw new Error(response.status === 500 ? 'Server error. Check that an LLM is configured (OPENAI_API_KEY, GEMINI_API_KEY, or ANTHROPIC_API_KEY).' : `Request failed (${response.status}). Please try again.`)
        }
        throw new Error('Invalid response from server. Please try again.')
      }

      if (!response.ok) {
        const errorMessage =
          (typeof data?.error === 'string' && data.error) ||
          (typeof data?.message === 'string' && data.message) ||
          (response.status === 401 && 'Not authenticated') ||
          (response.status === 503 && 'Service temporarily unavailable') ||
          `Request failed (${response.status}). Please try again.`
        console.error('[KRE Search] API Error:', {
          status: response.status,
          statusText: response.statusText,
          errorMessage,
          body: data,
        })
        throw new Error(errorMessage)
      }

      if (!data) {
        console.error('[KRE Search] Empty response:', data)
        throw new Error('Empty response from server. Please try again.')
      }

      console.log('[KRE Search] Response received:', {
        hasAnswer: !!data.answer,
        hasMultimodal: !!data.multimodal,
        hasContext: !!data.context,
        sources: data.sources,
        chunks: data.chunks?.length || 0,
        answerText: data.answer?.answer?.substring(0, 100) || 'No answer',
      })

      // Accept response if we have answer, or context/chunks (RAG pipeline may return context before full answer)
      if (!data.answer && !data.multimodal && (!data.chunks || data.chunks.length === 0) && !data.context) {
        console.warn('[KRE Search] Response missing answer, multimodal, chunks, and context')
        throw new Error('No results found. Please try a different query.')
      }

      // Set result and drive RAG phases with real data (thinking → searching → reviewing → done)
      setResult(data)
      setPreviousResult(null)
      setUploadedContext([])

      const queries =
        data.normalizedQuery?.subQueries?.length > 0
          ? data.normalizedQuery.subQueries
          : [data.query || searchQuery]
      const citations = data.context?.citations || []
      const sources = citations.slice(0, 12).map((c: { url?: string; snippet?: string; source?: string }) => {
        let title = c.source || 'Source'
        try {
          if (c.url) title = new URL(c.url).hostname.replace(/^www\./, '')
        } catch (_) {}
        return {
          title: title.length > 55 ? title.slice(0, 55) + '…' : title,
          url: c.url,
          snippet: c.snippet?.slice(0, 120),
          source: c.source,
        }
      })

      setSearchQueries(queries)
      setReviewingSources(sources)
      setRagPhase('searching')
      setTimeout(() => setRagPhase('reviewing'), 500)
      setTimeout(() => {
        setRagPhase('done')
        setIsSearching(false)
      }, 1200)

      if (data.answer) {
        const assistantMessage: ConversationMessage = {
          role: 'assistant',
          answer: data.answer.answer,
          response: data,
          timestamp: new Date().toISOString(),
        }
        setConversationHistory((prev) => [...prev, assistantMessage])
      }
    } catch (err: any) {
      console.error('[KRE Search] Unhandled error:', err)
      const message =
        typeof err?.message === 'string' && err.message.length > 0
          ? err.message
          : 'Search failed due to an unknown error.'
      setError(message)
      setRagPhase('idle')
      setIsSearching(false)
    } finally {
      setIsUpdating(false)
    }
  }, [ensureConversation, answerMode, selectedModel, uploadedContext, result])

  const handleSearchAgain = useCallback(() => {
    if (query) {
      handleSearch(query, scope)
    }
  }, [query, scope, handleSearch])

  const scrollToSource = useCallback((index: number) => {
    const sourceElement = document.getElementById(`source-${index}`)
    if (sourceElement) {
      sourceElement.scrollIntoView({ behavior: 'smooth', block: 'center' })
      setSelectedCitationIndex(index)
      setExpandedSources(true)
      // Remove highlight after 2 seconds
      setTimeout(() => {
        setSelectedCitationIndex(null)
      }, 2000)
    }
  }, [])

  const handleCitationClick = useCallback((index: number) => {
    scrollToSource(index)
  }, [scrollToSource])

  const handleModeChange = useCallback((mode: GeneralAnswerMode) => {
    setAnswerMode(mode)
    const option = MODE_OPTIONS.find((m) => m.id === mode)
    if (option) setQuery(option.label)
  }, [])

  const handleMoveToProject = useCallback(async (projectId: string | null) => {
    if (!activeConversationId) return
    try {
      const res = await fetch(`/api/kre/conversation/${activeConversationId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId }),
      })
      if (res.ok) {
        setCurrentProjectId(projectId)
        toast.success(projectId ? 'Moved to project' : 'Removed from project')
      } else {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error || 'Failed to move')
      }
    } catch (e) {
      toast.error('Failed to move')
    }
  }, [activeConversationId])

  const handleNewProjectForMove = useCallback(() => {
    setShowNewProjectModal(true)
  }, [])

  const handleProjectCreatedForMove = useCallback((project?: { _id: string }) => {
    if (project?._id && activeConversationId) {
      handleMoveToProject(project._id)
    }
  }, [activeConversationId, handleMoveToProject])

  const handleDeleteConversation = useCallback(async () => {
    if (!activeConversationId) return
    try {
      const res = await fetch(`/api/kre/conversation/${activeConversationId}`, { method: 'DELETE' })
      if (res.ok) {
        setActiveConversationId(null)
        setConversationHistory([])
        setResult(null)
        setError(null)
        onConversationChange?.(null)
        toast.success('Conversation deleted')
      } else {
        toast.error('Failed to delete')
      }
    } catch (e) {
      toast.error('Failed to delete')
    }
  }, [activeConversationId, onConversationChange])

  // If we were given an initial question (e.g. from Discover news), auto-run it once
  useEffect(() => {
    if (!initialQuestion || !initialQuestion.trim()) return
    // Only auto-run if user hasn't started a session yet
    if (result || conversationHistory.length > 0 || isSearching) return
    setQuery(initialQuestion)
    // Use current scope (defaults to 'all')
    handleSearch(initialQuestion, scope)
  }, [initialQuestion, result, conversationHistory.length, isSearching, handleSearch, scope])

  const shareMessages = useMemo(() => conversationHistory.map((m) => ({
    role: m.role,
    content: m.query || m.answer || '',
  })), [conversationHistory])

  const conversationTitleForShare = useMemo(() => {
    const first = conversationHistory.find((m) => m.role === 'user' && m.query)
    return (first && 'query' in first && first.query) ? String(first.query).slice(0, 60) : 'Shared Conversation'
  }, [conversationHistory])

  const showModeTabs = conversationHistory.length === 0 && !result

  // Shared input composer instance used for hero + sticky states
  const sharedComposer = (
    <GeneralInputComposer
      onSearch={handleSearch}
      onModeChange={handleModeChange}
      activeMode={answerMode}
      isLoading={isSearching}
      initialQuery={query}
      initialScope={scope}
      showModeTabs={showModeTabs}
      onFilesProcessed={(files) => {
        setUploadedContext(files)
      }}
    />
  )

  // Render component
  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-[#FCFCF9] dark:bg-[#1F2121]">
      {/* Top Bar with Domain Switcher and Tabs */}
      <GeneralTopBar
        currentDomain={domainId || 'general'}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        linkCount={webLinks.length}
        imageCount={images.length}
        showTabs={!!result && !isSearching}
        showShareAndMenu={hasActiveSession}
        onShareClick={() => setShowShareModal(true)}
        sessionMenuProps={hasActiveSession && activeConversationId ? {
          conversationId: activeConversationId,
          conversationTitle: conversationTitleForShare,
          currentProjectId,
          onStartGroupChat: () => setShowStartGroupChatModal(true),
          onPin: () => toast('Pin coming soon'),
          onArchive: () => toast('Archive coming soon'),
          onReport: () => toast('Report coming soon'),
          onDelete: handleDeleteConversation,
          onMoveToProject: handleMoveToProject,
          onNewProject: handleNewProjectForMove,
        } : undefined}
      />

      <LayoutGroup>
      {/* Main Content Area: scrollable content + single persistent input slot */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex-1 overflow-y-auto min-h-0 relative">
        {/* Conversation Thread: show whenever there are messages (including while searching) */}
        {conversationHistory.length > 0 && (
          <ConversationThread
            messages={conversationHistory}
            onCitationClick={handleCitationClick}
          />
        )}

        {/* Perplexity-style RAG progress: phases appear in sequence with real data */}
        {isSearching && query && ragPhase !== 'done' && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-[896px] mx-auto px-4 sm:px-6 md:px-8 py-4 space-y-5"
          >
            <div className="rounded-xl border border-gray-200/60 dark:border-gray-700/60 bg-white/80 dark:bg-gray-800/50 p-5 space-y-5">
              {/* Phase 1: Thinking — shown first, then marked done */}
              <div className="flex items-start gap-3">
                {ragPhase === 'thinking' ? (
                  <span className="flex h-2 w-2 mt-1.5 rounded-full bg-[#21808d] animate-pulse flex-shrink-0" aria-hidden />
                ) : (
                  <span className="flex h-5 w-5 mt-1 rounded-full bg-[#21808d] flex items-center justify-center flex-shrink-0" aria-hidden>
                    <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                  </span>
                )}
                <div>
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Thinking</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
                    {ragPhase === 'thinking' ? 'Understanding your question and planning search.' : 'Understanding your question and planning search.'}
                  </p>
                </div>
              </div>

              {/* Phase 2: Searching — shown after thinking, with actual search queries */}
              {(ragPhase === 'searching' || ragPhase === 'reviewing') && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="flex items-start gap-3"
                >
                  <span className="flex h-5 w-5 mt-1 rounded-full bg-[#21808d] flex items-center justify-center flex-shrink-0" aria-hidden>
                    <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Searching</p>
                    <div className="flex flex-wrap gap-2">
                      {searchQueries.map((q, i) => (
                        <span key={i} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-700/80 text-gray-700 dark:text-gray-300 text-sm">
                          <svg className="w-3.5 h-3.5 text-[#21808d] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                          </svg>
                          <span className="truncate max-w-[280px]">{q}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Phase 3: Reviewing sources — shown last before answer, with actual sources */}
              {ragPhase === 'reviewing' && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="flex items-start gap-3"
                >
                  <span className="flex h-2 w-2 mt-1.5 rounded-full bg-[#21808d] animate-pulse flex-shrink-0" aria-hidden />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Reviewing sources</p>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5 mb-3">
                      Filtering and ranking sources for a grounded answer.
                    </p>
                    <ul className="space-y-2 max-h-48 overflow-y-auto">
                      {reviewingSources.map((s, i) => (
                        <li key={i} className="flex items-center gap-2 text-sm">
                          <span className="flex h-6 w-6 rounded bg-[#21808d]/10 dark:bg-[#21808d]/20 flex items-center justify-center flex-shrink-0">
                            <svg className="w-3 h-3 text-[#21808d]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" /></svg>
                          </span>
                          {s.url ? (
                            <a href={s.url} target="_blank" rel="noopener noreferrer" className="truncate text-[#21808d] hover:underline flex-1 min-w-0">
                              {s.title}
                            </a>
                          ) : (
                            <span className="text-gray-600 dark:text-gray-400 truncate flex-1 min-w-0">{s.title}</span>
                          )}
                          {s.source && <span className="text-xs text-gray-400 dark:text-gray-500 flex-shrink-0">{s.source}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                </motion.div>
              )}
            </div>
          </motion.div>
        )}

        {/* Hero State with composer centered (when no results, not searching, and no conversation history) */}
        {!result && !isSearching && !error && conversationHistory.length === 0 && (
          <motion.div
            key="hero-state"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
            className="flex-1 flex flex-col items-center justify-center"
          >
            <GeneralHeroState>
              {sharedComposer}
            </GeneralHeroState>
          </motion.div>
        )}

        {/* Results Section */}
        {result && !isSearching && (
          <div className="max-w-[896px] mx-auto px-4 sm:px-6 md:px-8 py-6 sm:py-8 space-y-4 sm:space-y-6">
            {/* API Key Guidance */}
            {result && (result as any).apiKeyStatus && !(result as any).apiKeyStatus.hasWebSearch && (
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

          {/* Limited Sources Warning - Show if API keys are configured but no sources found */}
          {result &&
            (result as any).apiKeyStatus?.hasWebSearch &&
            result.answer?.metadata?.fallbackUsed &&
            result.context?.sources.web === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg"
            >
              <div className="flex items-start gap-3">
                <svg
                  className="w-5 h-5 text-yellow-600 dark:text-yellow-400 flex-shrink-0 mt-0.5"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    fillRule="evenodd"
                    d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                    clipRule="evenodd"
                  />
                </svg>
                <div>
                  <p className="font-medium text-yellow-800 dark:text-yellow-300 mb-1">
                    Limited Sources Found
                  </p>
                  <p className="text-sm text-yellow-700 dark:text-yellow-400">
                    Web search is configured, but no sources were found for this query. The answer uses AI knowledge as a fallback.
                  </p>
                </div>
              </div>
            </motion.div>
          )}

            {/* Perplexity Tabs - Already shown in TopBar, but keep for content organization */}
            <div className="space-y-6">

              {/* Tab Content */}
              <AnimatePresence mode="wait">
                {activeTab === 'answer' && (
                  <motion.div
                    key="answer"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                  >
                    {/* Answer Display - Perplexity-style clean formatting */}
                    {result.answer && result.answer.answer && result.answer.answer.trim().length > 0 && (
                      <div className="mb-8">
                        <KREAnswerDisplay
                          answer={result.answer}
                          query={query}
                          answerId={result.answerId}
                          onCitationClick={handleCitationClick}
                        />
                      </div>
                    )}
                    
                    {/* Show empty state if no answer */}
                    {(!result.answer || !result.answer.answer || result.answer.answer.trim().length === 0) && (
                      <div className="p-6 text-center text-gray-500 dark:text-gray-400">
                        <p className="text-base">No answer generated. Try rephrasing your query or check your search scope.</p>
                      </div>
                    )}

                    {/* Follow-up Questions */}
                    {result.answer?.followups && result.answer.followups.length > 0 && (
                      <div className="mt-8 pt-6 border-t border-gray-200/50 dark:border-gray-800/50">
                        <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4">
                          Related Questions
                        </h4>
                        <div className="space-y-2">
                          {result.answer.followups.map((followup, idx) => (
                            <button
                              key={idx}
                              onClick={() => {
                                setQuery(followup.replace('?', ''))
                                handleSearch(followup.replace('?', ''), scope)
                              }}
                              className="w-full text-left px-4 py-2.5 text-sm text-[#21808d] dark:text-[#21808d] hover:bg-[#21808d]/10 dark:hover:bg-[#21808d]/20 rounded-lg transition-colors"
                            >
                              {followup}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Source Cards - Perplexity-style */}
                    {result.answer?.citations && result.answer.citations.length > 0 && (
                      <div className="mt-8 pt-6 border-t border-gray-200/50 dark:border-gray-800/50">
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                            Sources ({result.answer.citations.length})
                          </h3>
                        </div>
                        <SourceCardsList
                          citations={result.answer.citations}
                          context={result.context}
                          selectedIndex={selectedCitationIndex}
                        />
                      </div>
                    )}

                    {/* PDF Download */}
                    {(result as any).multimodal?.pdf && (
                      <div className="mt-6 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h4 className="font-medium text-gray-900 dark:text-white">
                              PDF Report Available
                            </h4>
                            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                              {(result as any).multimodal.pdf.pageCount} pages
                            </p>
                          </div>
                          <a
                            href={(result as any).multimodal.pdf.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-4 py-2 text-sm font-medium text-white bg-[#21808d] hover:bg-[#1a6b77] rounded-lg transition-colors"
                          >
                            Download PDF
                          </a>
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}

                {activeTab === 'links' && (
                  <motion.div
                    key="links"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                  >
                    <LinksView links={webLinks} query={query} />
                  </motion.div>
                )}

                {activeTab === 'images' && (
                  <motion.div
                    key="images"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                  >
                    <ImagesView images={images} query={query} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}

      {/* Loading State — only when not showing phased RAG card */}
      {isSearching && (!query || ragPhase === 'done') && (
        <div className="flex flex-col items-center justify-center py-12">
          <div className="w-16 h-16 border-4 border-[#21808d] border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-gray-600 dark:text-gray-400">Searching sources...</p>
        </div>
      )}

      {/* Error State – production-grade: retry, dismiss, a11y */}
      {error && !isSearching && (
        <SearchErrorState
          message={error}
          onRetry={query ? handleSearchAgain : undefined}
          onDismiss={() => setError(null)}
          onOpenAuth={onOpenAuth}
        />
      )}

        </div>
        {/* Sticky bottom input slot: only shown when there is activity (results/error/history/searching) */}
        {(result || isSearching || error || conversationHistory.length > 0) && (
          <motion.div
            key="sticky-composer"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="flex-shrink-0 z-20 bg-transparent py-3 px-4 sm:py-4 sm:px-6 lg:py-4 lg:px-6"
          >
            {sharedComposer}
          </motion.div>
        )}
      </div>
      </LayoutGroup>

      <ShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        messages={shareMessages}
        chatId={activeConversationId ?? undefined}
        title={conversationTitleForShare}
      />
      <NewProjectModal
        isOpen={showNewProjectModal}
        onClose={() => setShowNewProjectModal(false)}
        onProjectCreated={handleProjectCreatedForMove}
      />
      <StartGroupChatModal
        isOpen={showStartGroupChatModal}
        onClose={() => setShowStartGroupChatModal(false)}
        domain="general"
      />
    </div>
  )
}
