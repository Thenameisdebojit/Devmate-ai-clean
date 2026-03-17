'use client'

import React, { useState, useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useAuthStore } from '../store/useAuthStore'
import { useChatStore } from '../store/useChatStore'
import { motion, AnimatePresence } from 'framer-motion'
import { FiPlus, FiMessageSquare, FiUser, FiSettings, FiLogOut, FiMenu, FiX, FiTrash2, FiBook, FiSidebar, FiSearch, FiFolder, FiFolderPlus, FiEdit3, FiMoreHorizontal, FiMapPin, FiChevronRight, FiUsers, FiChevronDown, FiBell, FiLink2, FiZap, FiKey } from 'react-icons/fi'
import Tooltip from './Tooltip'
import UserGuide from './UserGuide'
import NewProjectModal from './NewProjectModal'
import ProjectItem from './ProjectItem'
import ChatContextMenu from './ChatContextMenu'
import MoveToProjectModal from './MoveToProjectModal'
import ShareModal from './ShareModal'
import toast from 'react-hot-toast'
import DevmateLogoMark from './DevmateLogoMark'
import DarkModeMenuRow from './DarkModeMenuRow'

interface SidebarProps {
  onOpenAuth: () => void
  onNewChat: () => void
  onOpenSettings: () => void
  onLoadChat: (chatId: string) => void
  currentChatId: string | null
  isOpen?: boolean
  onToggle?: () => void
  useCompactSidebar?: boolean
  /** When false (e.g. App Generator domain), Dark mode row is hidden in account menu. */
  showDarkModeInAccountMenu?: boolean
}

export default function Sidebar({ 
  onOpenAuth, 
  onNewChat, 
  onOpenSettings, 
  onLoadChat, 
  currentChatId, 
  isOpen: isOpenProp = true, 
  onToggle,
  useCompactSidebar = false,
  showDarkModeInAccountMenu = true,
}: SidebarProps) {
  const [isMobileOpen, setIsMobileOpen] = useState(false)
  const [showUserGuide, setShowUserGuide] = useState(false)
  const [showNewProjectModal, setShowNewProjectModal] = useState(false)
  const [chatHistories, setChatHistories] = useState<any[]>([])
  const [projects, setProjects] = useState<any[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [showSearchInput, setShowSearchInput] = useState(false)
  const [isMounted, setIsMounted] = useState(false)
  const [contextMenu, setContextMenu] = useState<{
    chatId: string
    position: { x: number; y: number }
  } | null>(null)
  const [showMoveToProjectModal, setShowMoveToProjectModal] = useState(false)
  const [selectedChatForMove, setSelectedChatForMove] = useState<string | null>(null)
  const [showShareModal, setShowShareModal] = useState(false)
  const [selectedChatForShare, setSelectedChatForShare] = useState<{ id: string; title: string; messages: any[] } | null>(null)
  const [groupChats, setGroupChats] = useState<any[]>([])
  const [isProjectsExpanded, setIsProjectsExpanded] = useState(true)
  const [isGroupChatsExpanded, setIsGroupChatsExpanded] = useState(true)
  const [isChatsExpanded, setIsChatsExpanded] = useState(true)
  const [showProfileMenu, setShowProfileMenu] = useState(false)
  const [profileMenuPosition, setProfileMenuPosition] = useState<{ bottom: number; left: number } | null>(null)
  const profileTriggerRef = useRef<HTMLDivElement>(null)
  const [isPinned, setIsPinned] = useState(false)
  const { user, isAuthenticated, logout } = useAuthStore()
  const { messages, clearMessages } = useChatStore()

  // When pinned, ensure sidebar stays open
  const handlePinClick = () => {
    setIsPinned(!isPinned)
    if (!isPinned && useCompactSidebar && !isOpenProp) {
      // If pinning and sidebar is closed, open it
      onToggle?.()
    }
  }

  useEffect(() => {
    setIsMounted(true)
  }, [])

  const openProfileMenu = () => {
    const el = profileTriggerRef.current
    if (el) {
      const rect = el.getBoundingClientRect()
      setProfileMenuPosition({
        bottom: window.innerHeight - rect.top + 8,
        left: rect.right + 8,
      })
    }
    setShowProfileMenu(true)
  }

  const closeProfileMenu = () => setShowProfileMenu(false)

  const toggleProfileMenu = () => {
    if (showProfileMenu) {
      closeProfileMenu()
    } else {
      openProfileMenu()
    }
  }

  // Close profile menu when clicking outside (including portaled menu)
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement
      if (showProfileMenu && !target.closest('[data-profile-menu]') && !target.closest('[data-profile-menu-portal]')) {
        setShowProfileMenu(false)
      }
    }

    if (showProfileMenu) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showProfileMenu])

  useEffect(() => {
    if (isAuthenticated) {
      loadChatHistories()
      if (useCompactSidebar) {
        loadProjects()
        loadGroupChats()
      }
    }
  }, [isAuthenticated, messages, useCompactSidebar])

  // Ctrl+K shortcut to open search
  useEffect(() => {
    if (!useCompactSidebar) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        setShowSearchInput(prev => !prev)
        if (!showSearchInput) {
          setTimeout(() => {
            const el = document.getElementById('sidebar-search-input')
            el?.focus()
          }, 50)
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [useCompactSidebar, showSearchInput])

  const loadChatHistories = async () => {
    try {
      const response = await fetch('/api/chats')
      if (response.ok) {
        const data = await response.json()
        setChatHistories(data.chats || [])
      }
    } catch (error) {
      console.error('Failed to load chat histories:', error)
    }
  }

  const loadProjects = async () => {
    try {
      const response = await fetch('/api/projects')
      if (response.ok) {
        const data = await response.json()
        setProjects(data.projects || [])
      }
    } catch (error) {
      console.error('Failed to load projects:', error)
    }
  }

  const loadGroupChats = async () => {
    try {
      const response = await fetch('/api/group-chats')
      if (response.ok) {
        const data = await response.json()
        setGroupChats(data.groupChats || [])
      }
    } catch (error) {
      console.error('Failed to load group chats:', error)
    }
  }

  const handleNewChat = () => {
    onNewChat()
    if ((window.innerWidth < 1024)) {
      setIsMobileOpen(false)
    }
  }

  const handleLoadChat = (chatId: string) => {
    onLoadChat(chatId)
    if ((window.innerWidth < 1024)) {
      setIsMobileOpen(false)
    }
  }

  const handleDeleteChat = async (chatId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    if (!confirm('Delete this chat?')) return

    try {
      const response = await fetch(`/api/chats/${chatId}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        setChatHistories(prev => prev.filter(chat => chat._id !== chatId))
        if (currentChatId === chatId) {
          onNewChat()
        }
        toast.success('Chat deleted')
      }
    } catch (error) {
      toast.error('Failed to delete chat')
    }
  }

  const handleDeleteProject = async (projectId: string) => {
    try {
      const response = await fetch(`/api/projects/${projectId}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        setProjects(prev => prev.filter(p => p._id !== projectId))
        loadChatHistories()
        toast.success('Project deleted')
      }
    } catch (error) {
      toast.error('Failed to delete project')
    }
  }

  const handleEditProject = (projectId: string, name: string, description?: string) => {
    setProjects(prev => prev.map(p => 
      p._id === projectId ? { ...p, name, description } : p
    ))
  }

  const handleContextMenuClick = (e: React.MouseEvent, chatId: string) => {
    e.stopPropagation()
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    setContextMenu({
      chatId,
      position: { x: rect.right - 200, y: rect.bottom + 4 }
    })
  }

  const handleShareChat = async (chatId: string) => {
    try {
      const response = await fetch(`/api/chats/${chatId}`)
      if (response.ok) {
        const { chat } = await response.json()
        setSelectedChatForShare({
          id: chat._id,
          title: chat.title,
          messages: chat.messages || []
        })
        setShowShareModal(true)
      } else {
        toast.error('Failed to load chat')
      }
    } catch (error) {
      console.error('Share chat error:', error)
      toast.error('Failed to load chat')
    }
  }

  const handlePinChat = async (chatId: string) => {
    try {
      const chat = chatHistories.find(c => c._id === chatId)
      const newPinnedValue = !chat?.pinned

      const response = await fetch(`/api/chats/${chatId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinned: newPinnedValue }),
      })

      if (response.ok) {
        setChatHistories(prev => prev.map(c => 
          c._id === chatId ? { ...c, pinned: newPinnedValue } : c
        ))
        toast.success(newPinnedValue ? 'Chat pinned' : 'Chat unpinned')
        loadChatHistories()
      } else {
        toast.error('Failed to update chat')
      }
    } catch (error) {
      console.error('Pin chat error:', error)
      toast.error('Failed to update chat')
    }
  }

  const handleArchiveChat = async (chatId: string) => {
    try {
      const chat = chatHistories.find(c => c._id === chatId)
      const newArchivedValue = !chat?.archived

      const response = await fetch(`/api/chats/${chatId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ archived: newArchivedValue }),
      })

      if (response.ok) {
        setChatHistories(prev => prev.map(c => 
          c._id === chatId ? { ...c, archived: newArchivedValue } : c
        ))
        toast.success(newArchivedValue ? 'Chat archived' : 'Chat unarchived')
        loadChatHistories()
      } else {
        toast.error('Failed to update chat')
      }
    } catch (error) {
      console.error('Archive chat error:', error)
      toast.error('Failed to update chat')
    }
  }

  const handleMoveToProject = (chatId: string) => {
    setSelectedChatForMove(chatId)
    setShowMoveToProjectModal(true)
  }

  const handleMoveToProjectComplete = () => {
    loadChatHistories()
    loadProjects()
    loadGroupChats()
  }

  const handleStartGroupChat = async (chatId: string) => {
    try {
      const response = await fetch('/api/group-chats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'New group chat' }),
      })

      if (response.ok) {
        const { groupChat } = await response.json()
        toast.success('Group chat created!')
        loadGroupChats()
        window.location.href = `/group-chat/${groupChat._id}`
      } else {
        toast.error('Failed to create group chat')
      }
    } catch (error) {
      console.error('Start group chat error:', error)
      toast.error('Failed to create group chat')
    }
  }

  const handleLogout = async () => {
    await logout()
    clearMessages()
    setChatHistories([])
    setProjects([])
    setGroupChats([])
  }

  const getAvatarInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .substring(0, 2)
  }

  // Filter chats by search query, exclude archived, and sort (pinned first)
  const filteredChats = useMemo(() => {
    let chats = chatHistories
    
    // Filter out archived chats
    chats = chats.filter(chat => !chat.archived)
    
    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase()
      chats = chats.filter(chat => 
        chat.title.toLowerCase().includes(query)
      )
    }
    
    // Sort: pinned first, then by updatedAt
    chats.sort((a, b) => {
      if (a.pinned && !b.pinned) return -1
      if (!a.pinned && b.pinned) return 1
      const aDate = new Date(a.updatedAt || a.createdAt).getTime()
      const bDate = new Date(b.updatedAt || b.createdAt).getTime()
      return bDate - aDate
    })
    
    return chats
  }, [chatHistories, searchQuery])

  // Group chats by project (use String() to ensure consistent key types from Mongoose ObjectIds)
  const chatsByProject = useMemo(() => {
    const grouped: Record<string, any[]> = {}
    filteredChats.forEach(chat => {
      const projectId = chat.projectId ? String(chat.projectId) : 'unassigned'
      if (!grouped[projectId]) grouped[projectId] = []
      grouped[projectId].push(chat)
    })
    return grouped
  }, [filteredChats])

  // Get unassigned chats
  const unassignedChats = chatsByProject['unassigned'] || []

  // Split unassigned into pinned and unpinned for separate sections (ChatGPT style)
  const pinnedUnassignedChats = unassignedChats.filter(c => c.pinned)
  const unpinnedUnassignedChats = unassignedChats.filter(c => !c.pinned)

  // Get project chats (use String() for consistent key lookup)
  const projectChats = projects.map(project => ({
    project,
    chats: chatsByProject[String(project._id)] || [],
  }))

  const sidebarWidth = useCompactSidebar ? (isOpenProp ? 'w-64' : 'w-12') : 'w-80'
  const isMinimized = useCompactSidebar && !isOpenProp

  // Determine if sidebar should be visible
  const shouldShowSidebar = useMemo(() => {
    if (!isMounted) return false
    if (useCompactSidebar) return true
    if (typeof window === 'undefined') return false
    if (isMobileOpen && (window.innerWidth < 1024)) return true
    if (isOpenProp && (window.innerWidth >= 1024)) return true
    return false
  }, [isMounted, useCompactSidebar, isMobileOpen, isOpenProp])

  // Render component
  return (
    <>
      {/* Mobile Toggle */}
      <button
        onClick={() => setIsMobileOpen(!isMobileOpen)}
        className="lg:hidden fixed top-4 left-4 z-50 p-2 rounded-lg bg-[#21808d] text-white hover:bg-[#1a6b77] transition-all"
      >
        {isMobileOpen ? <FiX className="w-6 h-6" /> : <FiMenu className="w-6 h-6" />}
      </button>

      {/* Desktop Toggle - Only show if NOT using compact sidebar (old behavior) */}
      {!useCompactSidebar && !isOpenProp && (
        <button
          onClick={onToggle}
          className="hidden lg:block fixed top-4 left-4 z-50 p-2 rounded-md bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-all shadow-sm"
          title="Open sidebar"
        >
          <FiSidebar className="w-5 h-5" />
        </button>
      )}

      {shouldShowSidebar && (
        <AnimatePresence>
          <>
            {isMobileOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="lg:hidden fixed inset-0 bg-black/50 backdrop-blur-sm z-40"
                onClick={() => setIsMobileOpen(false)}
              />
            )}
            
            <motion.aside
              initial={useCompactSidebar ? undefined : { x: -300 }}
              animate={useCompactSidebar ? {} : { x: 0 }}
              exit={useCompactSidebar ? undefined : { x: -300 }}
              className={`fixed top-0 left-0 h-screen ${sidebarWidth} bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 flex flex-col z-40 overflow-hidden transition-all duration-300`}
            >
              {isMinimized ? (
                <>
                  {/* Minimized sidebar - ChatGPT style with toggle, new chat, search */}
                  <div className="flex flex-col h-full py-3">
                    <div className="flex flex-col items-center gap-1.5 px-2">
                      {/* App logo + open sidebar (ChatGPT-style top icon) - no tooltip to avoid black hover box */}
                      {/* DevMate logo - primary branding and open sidebar */}
                      <button
                        onClick={() => {
                          if (!isPinned) {
                            onToggle?.()
                          }
                        }}
                        disabled={isPinned}
                        className={`w-10 h-10 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors ${
                          isPinned ? 'opacity-50 cursor-not-allowed' : ''
                        }`}
                        aria-label={isPinned ? 'Sidebar is pinned' : 'Open sidebar'}
                        title={isPinned ? 'Sidebar is pinned' : 'Open sidebar'}
                      >
                        <DevmateLogoMark size="sm" variant="app" />
                      </button>
                      {/* New chat */}
                      <button
                        onClick={handleNewChat}
                        className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 transition-colors"
                        title="New chat"
                      >
                        <FiEdit3 className="w-5 h-5" />
                      </button>
                      {/* Search chats */}
                      <button
                        onClick={() => {
                          if (!isPinned) {
                            onToggle?.()
                          }
                        }}
                        disabled={isPinned}
                        className={`w-10 h-10 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 transition-colors ${
                          isPinned ? 'opacity-50 cursor-not-allowed' : ''
                        }`}
                        title={isPinned ? 'Sidebar is pinned' : 'Search chats'}
                      >
                        <FiSearch className="w-5 h-5" />
                      </button>
                    </div>
                    <div className="flex-1" />
                    <div className="flex flex-col items-center gap-1 px-2">
                      {/* Notifications */}
                      <button
                        onClick={() => window.location.href = '/settings/notifications'}
                        className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 transition-colors"
                        title="Notifications"
                      >
                        <FiBell className="w-5 h-5" />
                      </button>
                      {/* User avatar - Clickable with dropdown (menu rendered in portal to avoid overflow clip) */}
                      {user && (
                        <div className="relative" ref={profileTriggerRef} data-profile-menu>
                          <button
                            onClick={toggleProfileMenu}
                            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                            title={user.name || 'Profile'}
                          >
                            {user.avatar ? (
                              <img 
                                src={user.avatar} 
                                alt={user.name || 'User'} 
                                className="w-10 h-10 rounded-full object-cover"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-600 flex items-center justify-center text-gray-700 dark:text-gray-200 font-semibold text-sm">
                                {getAvatarInitials(user.name || 'U')}
                              </div>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Full sidebar */}
                  <div className={`${useCompactSidebar ? 'p-3' : 'p-4'} border-b border-gray-200 dark:border-gray-800 flex items-center justify-between flex-shrink-0`}>
                    <div className="flex items-center gap-2 min-w-0">
                      <DevmateLogoMark size={useCompactSidebar ? 'sm' : 'md'} variant={useCompactSidebar ? 'app' : 'default'} />
                      {useCompactSidebar ? (
                        <h1 className="text-lg font-bold bg-gradient-to-r from-[#21808d] to-[#1a6b77] bg-clip-text text-transparent">
                          Devmate AI
                        </h1>
                      ) : (
                        <div>
                          <h1 className="text-xl font-bold bg-gradient-to-r from-[#21808d] to-[#1a6b77] bg-clip-text text-transparent">
                            Devmate AI
                          </h1>
                          <p className="text-sm text-gray-500 dark:text-gray-400">AI workspace for developers</p>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {/* Desktop Close Button - Disabled when pinned (Pin not shown in non-general domain) */}
                      <button
                        onClick={() => {
                          if (!isPinned) {
                            onToggle?.()
                          }
                        }}
                        disabled={isPinned}
                        className={`hidden lg:block p-1.5 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 ${
                          isPinned ? 'opacity-50 cursor-not-allowed' : ''
                        }`}
                        title={isPinned ? 'Unpin sidebar to close' : 'Close sidebar'}
                      >
                        <FiSidebar className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {isAuthenticated ? (
                    <>
                      {useCompactSidebar ? (
                        // ChatGPT-style compact text links
                        <div className="px-2 pt-1 pb-2 flex-shrink-0 space-y-0.5">
                          <button
                            onClick={handleNewChat}
                            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-gray-800 dark:text-gray-200"
                          >
                            <FiEdit3 className="w-[18px] h-[18px]" />
                            <span className="text-sm">New chat</span>
                          </button>
                          <button
                            onClick={() => {
                              setShowSearchInput(prev => !prev)
                              if (!showSearchInput) {
                                setTimeout(() => {
                                  const el = document.getElementById('sidebar-search-input')
                                  el?.focus()
                                }, 50)
                              } else {
                                setSearchQuery('')
                              }
                            }}
                            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-gray-800 dark:text-gray-200"
                          >
                            <FiSearch className="w-[18px] h-[18px]" />
                            <span className="text-sm flex-1 text-left">Search chats</span>
                            <span className="text-[11px] text-gray-400 dark:text-gray-500 ml-auto">Ctrl K</span>
                          </button>
                          {/* New project link - ChatGPT style */}
                          <button
                            onClick={() => setShowNewProjectModal(true)}
                            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-gray-800 dark:text-gray-200"
                          >
                            <FiFolderPlus className="w-[18px] h-[18px]" />
                            <span className="text-sm">New project</span>
                          </button>
                          {/* Search input that appears when toggled */}
                          {showSearchInput && (
                            <div className="px-1 pt-1">
                              <div className="relative">
                                <FiSearch className="absolute left-2.5 top-1/2 transform -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                                <input
                                  id="sidebar-search-input"
                                  type="text"
                                  value={searchQuery}
                                  onChange={(e) => setSearchQuery(e.target.value)}
                                  onBlur={() => {
                                    if (!searchQuery) setShowSearchInput(false)
                                  }}
                                  placeholder="Search..."
                                  className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-[#21808d]"
                                  autoFocus
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="p-4 flex-shrink-0 space-y-2">
                          <button
                            onClick={handleNewChat}
                            className="w-full flex items-center gap-3 px-4 py-3 bg-gradient-to-r from-[#21808d] to-[#1a6b77] text-white rounded-lg hover:from-[#1a6b77] hover:to-[#155a66] transition-all font-medium"
                          >
                            <FiPlus className="w-5 h-5" />
                            New Chat
                          </button>
                        </div>
                      )}

                      <div className="flex-1 overflow-hidden flex flex-col px-3 pb-3 min-h-0">
                        <div className="flex-1 overflow-y-auto min-h-0" style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(156, 163, 175, 0.3) transparent' }}>
                          {useCompactSidebar ? (
                            <>
                              {(projectChats.length > 0 || useCompactSidebar) && (
                                <div className="mb-4">
                                  <button
                                    onClick={() => setIsProjectsExpanded(!isProjectsExpanded)}
                                    className="flex items-center justify-between w-full mb-2 group"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      {isProjectsExpanded ? (
                                        <FiChevronDown className="w-3 h-3 text-gray-400" />
                                      ) : (
                                        <FiChevronRight className="w-3 h-3 text-gray-400" />
                                      )}
                                      <h3 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase flex-shrink-0">
                                        Projects
                                      </h3>
                                    </div>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        setShowNewProjectModal(true)
                                      }}
                                      className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors opacity-0 group-hover:opacity-100"
                                      title="New project"
                                    >
                                      <FiPlus className="w-3.5 h-3.5" />
                                    </button>
                                  </button>
                                  {isProjectsExpanded && (
                                    <div className="space-y-1">
                                      {projectChats.map(({ project, chats }) => (
                                        <ProjectItem
                                          key={project._id}
                                          project={project}
                                          chats={chats}
                                          currentChatId={currentChatId}
                                          onLoadChat={handleLoadChat}
                                          onDeleteChat={handleDeleteChat}
                                          onDeleteProject={handleDeleteProject}
                                          onEditProject={handleEditProject}
                                        />
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                              {/* Group Chats section */}
                              {groupChats.length > 0 && (
                                <div className="mb-3">
                                  <button
                                    onClick={() => setIsGroupChatsExpanded(!isGroupChatsExpanded)}
                                    className="flex items-center gap-1.5 w-full mb-2"
                                  >
                                    {isGroupChatsExpanded ? (
                                      <FiChevronDown className="w-3 h-3 text-gray-400" />
                                    ) : (
                                      <FiChevronRight className="w-3 h-3 text-gray-400" />
                                    )}
                                    <FiUsers className="w-3 h-3" />
                                    <h3 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase flex-shrink-0">
                                      Group Chats
                                    </h3>
                                  </button>
                                  {isGroupChatsExpanded && (
                                    <div className="space-y-0.5">
                                      {groupChats.map((gc) => (
                                        <a
                                          key={gc._id}
                                          href={`/group-chat/${gc._id}`}
                                          className="flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 transition-all group"
                                        >
                                          <FiUsers className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                                          <span className="text-xs truncate flex-1 text-gray-600 dark:text-gray-300">
                                            {gc.title}
                                          </span>
                                          <span className="text-[10px] text-gray-400 flex-shrink-0">
                                            {gc.members?.length || 1}
                                          </span>
                                        </a>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                              {/* Pinned chats section (ChatGPT style) */}
                              {pinnedUnassignedChats.length > 0 && (
                                <div className="mb-3">
                                  <h3 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-2 flex-shrink-0 flex items-center gap-1.5">
                                    <FiMapPin className="w-3 h-3 text-gray-900 dark:text-gray-100" />
                                    Pinned
                                  </h3>
                                  <div className="space-y-0.5">
                                    {pinnedUnassignedChats.map((chat) => (
                                      <div
                                        key={chat._id}
                                        onClick={() => handleLoadChat(chat._id)}
                                        className={`flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer transition-all group ${
                                          currentChatId === chat._id
                                            ? 'bg-[#21808d]/10 dark:bg-[#21808d]/20'
                                            : 'hover:bg-gray-100 dark:hover:bg-gray-800'
                                        }`}
                                      >
                                        <FiMessageSquare className={`w-3.5 h-3.5 flex-shrink-0 ${
                                          currentChatId === chat._id
                                            ? 'text-[#21808d]'
                                            : 'text-gray-400'
                                        }`} />
                                        <span className={`text-xs truncate flex-1 ${
                                          currentChatId === chat._id
                                            ? 'text-[#21808d] font-medium'
                                            : 'text-gray-600 dark:text-gray-300'
                                        }`}>
                                          {chat.title}
                                        </span>
                                        <FiMapPin className="w-3.5 h-3.5 text-gray-900 dark:text-gray-100 flex-shrink-0" />
                                        <button
                                          onClick={(e) => handleContextMenuClick(e, chat._id)}
                                          className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition-opacity"
                                        >
                                          <FiMoreHorizontal className="w-3 h-3 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                              {/* Regular (unpinned) chats section */}
                              {unpinnedUnassignedChats.length > 0 && (
                                <div>
                                  <button
                                    onClick={() => setIsChatsExpanded(!isChatsExpanded)}
                                    className="flex items-center gap-1.5 w-full mb-2"
                                  >
                                    {isChatsExpanded ? (
                                      <FiChevronDown className="w-3 h-3 text-gray-400" />
                                    ) : (
                                      <FiChevronRight className="w-3 h-3 text-gray-400" />
                                    )}
                                    <h3 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase flex-shrink-0">
                                      Chats
                                    </h3>
                                  </button>
                                  {isChatsExpanded && (
                                    <div className="space-y-0.5">
                                      {unpinnedUnassignedChats.map((chat) => (
                                        <div
                                          key={chat._id}
                                          onClick={() => handleLoadChat(chat._id)}
                                          className={`flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer transition-all group ${
                                            currentChatId === chat._id
                                              ? 'bg-[#21808d]/10 dark:bg-[#21808d]/20'
                                              : 'hover:bg-gray-100 dark:hover:bg-gray-800'
                                          }`}
                                        >
                                          <FiMessageSquare className={`w-3.5 h-3.5 flex-shrink-0 ${
                                            currentChatId === chat._id
                                              ? 'text-[#21808d]'
                                              : 'text-gray-400'
                                          }`} />
                                          <span className={`text-xs truncate flex-1 ${
                                            currentChatId === chat._id
                                              ? 'text-[#21808d] font-medium'
                                              : 'text-gray-600 dark:text-gray-300'
                                          }`}>
                                            {chat.title}
                                          </span>
                                          <button
                                            onClick={(e) => handleContextMenuClick(e, chat._id)}
                                            className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition-opacity"
                                          >
                                            <FiMoreHorizontal className="w-3 h-3 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" />
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                              {projectChats.length === 0 && unassignedChats.length === 0 && groupChats.length === 0 && (
                                <p className="text-xs text-gray-400 dark:text-gray-500 text-center py-8">
                                  {searchQuery ? 'No chats found' : 'No chat history yet'}
                                </p>
                              )}
                            </>
                          ) : (
                            <>
                              <h3 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-3 flex-shrink-0 px-1">
                                Chats
                              </h3>
                              <div 
                                className="flex-1 overflow-y-auto min-h-0"
                                style={{ 
                                  scrollbarWidth: 'thin',
                                  scrollbarColor: 'rgba(156, 163, 175, 0.3) transparent'
                                }}
                              >
                                {filteredChats.length === 0 ? (
                                  <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-8">
                                    {searchQuery ? 'No chats found' : 'No chat history yet'}
                                  </p>
                                ) : (
                                  <div className="space-y-1.5 pr-2">
                                    {filteredChats.map((chat) => {
                                      const chatDate = chat.updatedAt || chat.createdAt
                                      const dateStr = chatDate ? new Date(chatDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''
                                      return (
                                        <div
                                          key={chat._id}
                                          onClick={() => handleLoadChat(chat._id)}
                                          className={`flex items-start gap-2.5 px-3 py-2.5 rounded-lg cursor-pointer transition-all group ${
                                            currentChatId === chat._id
                                              ? 'bg-[#21808d]/10 dark:bg-[#21808d]/20 border border-[#21808d]/30 dark:border-[#21808d]/40 shadow-sm'
                                              : 'hover:bg-gray-100 dark:hover:bg-gray-800 border border-transparent hover:border-gray-200 dark:hover:border-gray-700'
                                          }`}
                                        >
                                          <FiMessageSquare className={`w-4 h-4 flex-shrink-0 mt-0.5 ${
                                            currentChatId === chat._id
                                              ? 'text-[#21808d] dark:text-[#21808d]'
                                              : 'text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-300'
                                          }`} />
                                          {chat.pinned && (
                                            <FiMapPin className="w-3.5 h-3.5 text-gray-900 dark:text-gray-100 flex-shrink-0 mt-0.5" />
                                          )}
                                          <div className="flex-1 min-w-0">
                                            <span className={`block text-sm font-medium truncate leading-tight ${
                                              currentChatId === chat._id
                                                ? 'text-[#21808d] dark:text-[#21808d]'
                                                : 'text-gray-700 dark:text-gray-300'
                                            }`}>
                                              {chat.title}
                                            </span>
                                            {dateStr && (
                                              <span className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 block leading-tight">
                                                {dateStr}
                                              </span>
                                            )}
                                          </div>
                                          <button
                                            onClick={(e) => handleDeleteChat(chat._id, e)}
                                            className="opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 -mr-1"
                                            title="Delete chat"
                                          >
                                            <FiTrash2 className="w-4 h-4 text-gray-400 hover:text-red-500 dark:hover:text-red-400" />
                                          </button>
                                        </div>
                                      )
                                    })}
                                  </div>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="border-t border-gray-200 dark:border-gray-800 p-3 flex-shrink-0">
                        {/* Profile Icon with Dropdown (menu rendered in portal to avoid overflow clip) */}
                        <div className="relative" ref={profileTriggerRef} data-profile-menu>
                          <button
                            onClick={toggleProfileMenu}
                            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                          >
                            {user?.avatar ? (
                              <img 
                                src={user.avatar} 
                                alt={user.name || 'User'} 
                                className="w-8 h-8 rounded-full object-cover flex-shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-600 flex items-center justify-center text-gray-700 dark:text-gray-200 font-semibold text-sm flex-shrink-0">
                                {getAvatarInitials(user?.name || 'U')}
                              </div>
                            )}
                            {!useCompactSidebar && (
                              <div className="flex-1 min-w-0 text-left">
                                <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                                  {user?.name}
                                </p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                                  {user?.email}
                                </p>
                              </div>
                            )}
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center p-6">
                      <div className="w-16 h-16 rounded-2xl bg-gradient-to-r from-[#21808d] to-[#1a6b77] flex items-center justify-center mb-4">
                        <FiUser className="w-8 h-8 text-white" />
                      </div>
                      <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                        Welcome to Devmate
                      </h3>
                      <p className="text-sm text-gray-500 dark:text-gray-400 text-center mb-6">
                        Sign in to save your chat history and access your conversations from anywhere.
                      </p>
                      <button
                        onClick={() => {
                          onOpenAuth()
                          if ((window.innerWidth < 1024)) {
                            setIsMobileOpen(false)
                          }
                        }}
                        className="px-6 py-3 bg-gradient-to-r from-[#21808d] to-[#1a6b77] text-white rounded-lg hover:from-[#1a6b77] hover:to-[#155a66] transition-all font-medium"
                      >
                        Sign In / Sign Up
                      </button>
                    </div>
                  )}
                </>
              )}
            </motion.aside>
          </>
        </AnimatePresence>
      )}

      <UserGuide isOpen={showUserGuide} onClose={() => setShowUserGuide(false)} />
      
      {/* Context Menu */}
      {contextMenu && useCompactSidebar && (() => {
        const chat = chatHistories.find(c => c._id === contextMenu.chatId)
        if (!chat) return null
        return (
          <ChatContextMenu
            isOpen={true}
            onClose={() => setContextMenu(null)}
            position={contextMenu.position}
            chat={chat}
            onShare={() => handleShareChat(contextMenu.chatId)}
            onPin={() => handlePinChat(contextMenu.chatId)}
            onArchive={() => handleArchiveChat(contextMenu.chatId)}
            onMoveToProject={() => handleMoveToProject(contextMenu.chatId)}
            onStartGroupChat={() => handleStartGroupChat(contextMenu.chatId)}
            onDelete={() => handleDeleteChat(contextMenu.chatId)}
            showMoveToProject={useCompactSidebar}
          />
        )
      })()}

      {/* Move to Project Modal */}
      {selectedChatForMove && (
        <MoveToProjectModal
          isOpen={showMoveToProjectModal}
          onClose={() => {
            setShowMoveToProjectModal(false)
            setSelectedChatForMove(null)
          }}
          chatId={selectedChatForMove}
          currentProjectId={chatHistories.find(c => c._id === selectedChatForMove)?.projectId}
          onMoveComplete={handleMoveToProjectComplete}
        />
      )}

      {/* Share Modal */}
      {selectedChatForShare && (
        <ShareModal
          isOpen={showShareModal}
          onClose={() => {
            setShowShareModal(false)
            setSelectedChatForShare(null)
          }}
          messages={selectedChatForShare.messages}
          chatId={selectedChatForShare.id}
          title={selectedChatForShare.title}
        />
      )}

      {/* Profile dropdown menu (portal so it is not clipped by sidebar overflow) */}
      {typeof document !== 'undefined' && showProfileMenu && user && profileMenuPosition && createPortal(
        <AnimatePresence>
          <motion.div
            data-profile-menu-portal
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.15 }}
            className="fixed w-64 bg-white dark:bg-[#2A2C2C] rounded-xl shadow-lg border border-gray-200/50 dark:border-gray-700/50 z-[100] overflow-hidden"
            style={{
              left: profileMenuPosition.left,
              bottom: profileMenuPosition.bottom,
            }}
            onMouseLeave={closeProfileMenu}
          >
            <div className="px-4 py-3 border-b border-gray-200/50 dark:border-gray-700/50">
              <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{user.name}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{user.email}</p>
            </div>
            {showDarkModeInAccountMenu && (
              <div className="border-b border-gray-200/50 dark:border-gray-700/50">
                <DarkModeMenuRow />
              </div>
            )}
            <div className="py-1">
              <button onClick={() => { window.location.href = '/settings/account'; closeProfileMenu() }} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"><FiSettings className="w-4 h-4" /><span>Account</span></button>
              <button onClick={() => { window.location.href = '/settings/preferences'; closeProfileMenu() }} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"><FiSettings className="w-4 h-4" /><span>Preferences</span></button>
              <button onClick={() => { window.location.href = '/settings/personalization'; closeProfileMenu() }} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"><FiUser className="w-4 h-4" /><span>Personalization</span></button>
              <button onClick={() => { window.location.href = '/settings/assistant'; closeProfileMenu() }} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"><FiZap className="w-4 h-4" /><span>Assistant</span></button>
              <button onClick={() => { window.location.href = '/settings/shortcuts'; closeProfileMenu() }} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"><FiZap className="w-4 h-4" /><span>Shortcuts</span></button>
              <button onClick={() => { window.location.href = '/settings/notifications'; closeProfileMenu() }} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"><FiBell className="w-4 h-4" /><span>Notifications</span></button>
              <button onClick={() => { window.location.href = '/settings/connectors'; closeProfileMenu() }} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"><FiLink2 className="w-4 h-4" /><span>Connectors</span></button>
              <button onClick={() => { window.location.href = '/settings/api'; closeProfileMenu() }} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"><FiKey className="w-4 h-4" /><span>API</span></button>
              <div className="border-t border-gray-200/50 dark:border-gray-700/50 my-1" />
              <button onClick={() => { window.location.href = '/settings/account'; closeProfileMenu() }} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"><FiSettings className="w-4 h-4" /><span>All settings</span></button>
              <button onClick={() => { handleLogout(); closeProfileMenu() }} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"><FiLogOut className="w-4 h-4" /><span>Sign out</span></button>
            </div>
          </motion.div>
        </AnimatePresence>,
        document.body
      )}

      {useCompactSidebar && (
        <NewProjectModal
          isOpen={showNewProjectModal}
          onClose={() => setShowNewProjectModal(false)}
          onProjectCreated={loadProjects}
        />
      )}
    </>
  )
}
