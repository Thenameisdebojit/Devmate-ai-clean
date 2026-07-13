'use client'

import { useCallback, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import KRESearchPanel from './KRESearchPanel'
import GeneralHistorySidebar from './GeneralHistorySidebar'
import GeneralHistoryPage from './GeneralHistoryPage'
import GeneralDiscoverPage from './GeneralDiscoverPage'
import GeneralSpacesPage from './GeneralSpacesPage'
import GeneralFinancePage from './GeneralFinancePage'
import GeneralSectionPlaceholder from './GeneralSectionPlaceholder'
import GeneralNavRail, { GeneralNavItemKey } from '../GeneralNavRail'

const SECTION_LABELS: Record<GeneralNavItemKey, string> = {
  history: 'History',
  discover: 'Discover',
  spaces: 'Spaces',
  finance: 'Finance',
  travel: 'Travel',
  academic: 'Academic',
  sports: 'Sports',
  patents: 'Patents',
}

/**
 * GeneralPerplexityShell
 * Perplexity-style layout: fixed icon rail + hover/pin overlay sidebar + main KRE panel (never shifts)
 */

interface GeneralPerplexityShellProps {
  onOpenAuth?: () => void
}

export default function GeneralPerplexityShell({ onOpenAuth }: GeneralPerplexityShellProps) {
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [conversationMessages, setConversationMessages] = useState<any[]>([])
  const [activeNavItem, setActiveNavItem] = useState<GeneralNavItemKey | null>(null)
  const [hoveredNavItem, setHoveredNavItem] = useState<GeneralNavItemKey | null>(null)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isSidebarPinned, setIsSidebarPinned] = useState(false)
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  const handleNewConversation = useCallback(async (): Promise<string | null> => {
    try {
      const res = await fetch('/api/kre/conversation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const data = await res.json()
      if (!res.ok) {
        console.error('[GeneralPerplexityShell] Failed to create conversation:', data.error)
        setConversationMessages([])
        return null
      }
      const id = data.conversationId as string
      setActiveConversationId(id)
      setConversationMessages([])
      return id
    } catch (error) {
      console.error('[GeneralPerplexityShell] Error creating conversation:', error)
      setConversationMessages([])
      return null
    }
  }, [])

  const handleConversationChange = (conversationId: string | null, messages?: any[]) => {
    setActiveConversationId(conversationId)
    setConversationMessages(messages || [])
  }

  // Hover logic: open on rail/panel hover, close with delay when mouse leaves both
  const handleRailOrPanelEnter = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current)
    setIsSidebarOpen(true)
  }

  const handleRailOrPanelLeave = () => {
    if (isSidebarPinned) return
    hoverTimeoutRef.current = setTimeout(() => {
      setIsSidebarOpen(false)
    }, 300)
  }

  const handlePinnedChange = (pinned: boolean) => {
    setIsSidebarPinned(pinned)
    if (pinned) setIsSidebarOpen(true)
    if (!pinned) setIsSidebarOpen(false)
  }

  const handleNewChatFromRail = useCallback(async () => {
    const id = await handleNewConversation()
    if (id) {
      setActiveConversationId(id)
      setConversationMessages([])
      // Always show General chat session (KRE panel) when starting a new chat, no matter which page (Discover, Finance, History) was active
      setActiveNavItem(null)
    } else {
      setActiveConversationId(null)
      setConversationMessages([])
      setActiveNavItem(null)
    }
  }, [handleNewConversation])

  const sidebarVisible = isSidebarOpen || isSidebarPinned

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-[#FCFCF9] dark:bg-[#1F2121]">
      {/* Left icon rail (Perplexity-style, fixed 64px) */}
      <GeneralNavRail
        activeItem={activeNavItem}
        onActiveChange={(item) => {
          setActiveNavItem(item)
          setIsSidebarOpen(true)
        }}
        onHoverChange={(hovering) => {
          if (hovering) handleRailOrPanelEnter()
          else handleRailOrPanelLeave()
        }}
        onHoverItem={(key) => setHoveredNavItem(key)}
        onNewChat={handleNewChatFromRail}
        onOpenAuth={onOpenAuth}
      />

      {/* Overlay sidebar panel - sits ON TOP of main, never shifts it */}
      <AnimatePresence>
        {sidebarVisible && (
          <div
            onMouseEnter={handleRailOrPanelEnter}
            onMouseLeave={handleRailOrPanelLeave}
          >
            <GeneralHistorySidebar
              activeConversationId={activeConversationId}
              onSelectConversation={handleConversationChange}
              onNewConversation={handleNewConversation}
              activeItem={hoveredNavItem ?? activeNavItem ?? 'history'}
              isOpen={isSidebarOpen}
              pinned={isSidebarPinned}
              onPinnedChange={handlePinnedChange}
            />
          </div>
        )}
      </AnimatePresence>

      {/* Main content: section-specific page or KRE search panel */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {activeNavItem === null && (
          <KRESearchPanel
            conversationId={activeConversationId ?? undefined}
            onConversationChange={handleConversationChange}
            conversationMessages={conversationMessages}
            onOpenAuth={onOpenAuth}
          />
        )}
        {activeNavItem === 'history' && (
          <GeneralHistoryPage
            activeConversationId={activeConversationId}
            onSelectConversation={handleConversationChange}
            onNewConversation={handleNewConversation}
          />
        )}
        {activeNavItem === 'discover' && <GeneralDiscoverPage />}
        {activeNavItem === 'spaces' && <GeneralSpacesPage />}
        {activeNavItem === 'finance' && <GeneralFinancePage />}
        {activeNavItem !== null &&
          activeNavItem !== 'history' &&
          activeNavItem !== 'discover' &&
          activeNavItem !== 'spaces' &&
          activeNavItem !== 'finance' && (
            <GeneralSectionPlaceholder
              sectionName={SECTION_LABELS[activeNavItem]}
            />
          )}
      </main>
    </div>
  )
}
