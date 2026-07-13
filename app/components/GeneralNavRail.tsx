'use client'

import React, { useEffect, useState, useRef } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { FiClock, FiCompass, FiGrid, FiTrendingUp, FiMoreHorizontal, FiBookOpen, FiGlobe, FiAward, FiActivity, FiUser, FiSettings, FiLogOut, FiBell, FiLink2, FiZap, FiKey, FiPlus } from 'react-icons/fi'
import { motion, AnimatePresence } from 'framer-motion'
import CustomizeNavModal from './CustomizeNavModal'
import DevmateLogoMark from './DevmateLogoMark'
import DarkModeMenuRow from './DarkModeMenuRow'
import { useAuthStore } from '@/app/store/useAuthStore'

const STORAGE_KEY = 'devmate-general-nav-settings'

export type GeneralNavItemKey =
  | 'history'
  | 'discover'
  | 'spaces'
  | 'finance'
  | 'travel'
  | 'academic'
  | 'sports'
  | 'patents'

export interface GeneralNavSettings {
  history: boolean
  discover: boolean
  spaces: boolean
  finance: boolean
  travel: boolean
  academic: boolean
  sports: boolean
  patents: boolean
}

const defaultSettings: GeneralNavSettings = {
  history: true, // always visible, not configurable in modal
  discover: true,
  spaces: true,
  finance: true,
  travel: false,
  academic: false,
  sports: false,
  patents: false,
}

// Order of items in the rail, matching Perplexity
const NAV_ORDER: GeneralNavItemKey[] = [
  'history',
  'discover',
  'spaces',
  'finance',
  'travel',
  'academic',
  'sports',
  'patents',
]

const ALL_ITEMS: { key: GeneralNavItemKey; label: string; icon: JSX.Element }[] = [
  { key: 'history', label: 'History', icon: <FiClock className="w-5 h-5" /> },
  { key: 'discover', label: 'Discover', icon: <FiCompass className="w-5 h-5" /> },
  { key: 'spaces', label: 'Spaces', icon: <FiGrid className="w-5 h-5" /> },
  { key: 'finance', label: 'Finance', icon: <FiTrendingUp className="w-5 h-5" /> },
  { key: 'travel', label: 'Travel', icon: <FiGlobe className="w-5 h-5" /> },
  { key: 'academic', label: 'Academic', icon: <FiBookOpen className="w-5 h-5" /> },
  { key: 'sports', label: 'Sports', icon: <FiActivity className="w-5 h-5" /> },
  { key: 'patents', label: 'Patents', icon: <FiAward className="w-5 h-5" /> },
]

export interface GeneralNavRailProps {
  activeItem: GeneralNavItemKey | null
  onActiveChange: (item: GeneralNavItemKey) => void
  onHoverChange?: (hovering: boolean) => void
  onHoverItem?: (key: GeneralNavItemKey | null) => void
  onNewChat?: () => void
  onOpenAuth?: () => void
}

export default function GeneralNavRail({ activeItem, onActiveChange, onHoverChange, onHoverItem, onNewChat, onOpenAuth }: GeneralNavRailProps) {
  const router = useRouter()
  const pathname = usePathname()
  const { user } = useAuthStore()
  const [settings, setSettings] = useState<GeneralNavSettings>(defaultSettings)
  const [showCustomize, setShowCustomize] = useState(false)
  const [showMoreMenu, setShowMoreMenu] = useState(false)
  const [showProfileMenu, setShowProfileMenu] = useState(false)
  const profileMenuRef = useRef<HTMLDivElement>(null)

  const getAvatarInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .substring(0, 2)
  }

  // Close profile menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showProfileMenu && profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false)
      }
    }

    if (showProfileMenu) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showProfileMenu])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        setSettings({ ...defaultSettings, ...parsed })
      }
    } catch {
      // ignore localStorage errors
    }
  }, [])

  const handleSettingsChange = (updated: GeneralNavSettings) => {
    setSettings(updated)
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
    }
  }

  const handleNavClick = (key: GeneralNavItemKey) => {
    onActiveChange(key)
    setShowMoreMenu(false)

    // For now, stay on /domain/general; we just visually match Perplexity's rail.
    if (!pathname?.startsWith('/domain/general')) {
      router.push('/domain/general')
    }
  }

  const orderedItems = NAV_ORDER.map(
    (key) => ALL_ITEMS.find((item) => item.key === key)!
  )

  // Items that appear as primary icons in the rail
  const primaryItems = orderedItems.filter((item) =>
    item.key === 'history' ? true : settings[item.key]
  )

  // Items that are hidden from the rail but appear in the More popover
  const moreItems = orderedItems.filter(
    (item) => item.key !== 'history' && !settings[item.key]
  )

  const isMoreActive =
    activeItem !== null &&
    (activeItem === 'travel' ||
      activeItem === 'academic' ||
      activeItem === 'sports' ||
      activeItem === 'patents')

  return (
    <>
      <aside
        className="hidden lg:flex flex-col justify-between items-center w-20 min-h-screen bg-[#FCFCF9] dark:bg-[#1F2121] border-r border-gray-200/40 dark:border-gray-800/40 py-4 z-50 relative flex-shrink-0"
      >
        {/* Top: Devmate logo */}
        <button
          onClick={() => router.push('/domain/general')}
          className="hover:shadow-md transition-shadow"
          title="Devmate"
        >
          <DevmateLogoMark />
        </button>

        {/* New chat (+) - between logo and history */}
        {onNewChat && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onNewChat()
            }}
            className="mt-2 w-10 h-10 rounded-full flex items-center justify-center bg-gray-200/90 dark:bg-gray-700/90 border border-gray-300/80 dark:border-gray-600/80 text-gray-800 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors focus:outline-none focus:ring-2 focus:ring-[#21808d]/40"
            title="New chat"
            aria-label="New chat"
          >
            <FiPlus className="w-5 h-5" />
          </button>
        )}

        {/* Middle: nav items with labels under icons (compact spacing like Perplexity) */}
        <nav className="mt-1.5 flex-1 flex flex-col items-center gap-1">
          {primaryItems.map((item) => {
            const isActive = activeItem !== null && activeItem === item.key
            return (
              <button
                key={item.key}
                onClick={() => handleNavClick(item.key)}
                onMouseEnter={() => {
                  onHoverItem?.(item.key)
                  onHoverChange?.(true)
                }}
                onMouseLeave={() => {
                  onHoverItem?.(null)
                  onHoverChange?.(false)
                }}
                className={`flex flex-col items-center gap-0.5 py-0.5 px-0.5 rounded-lg transition-colors min-w-0 ${
                  isActive
                    ? 'bg-[#F0F2F5] dark:bg-gray-700/50 text-gray-800 dark:text-gray-200'
                    : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
                title={item.label}
              >
                <span className="flex items-center justify-center w-10 h-10 rounded-full flex-shrink-0">
                  {React.cloneElement(item.icon as React.ReactElement<{ className?: string }>, { className: 'w-5 h-5' })}
                </span>
                <span className="text-[10px] font-medium truncate w-full text-center leading-tight">{item.label}</span>
              </button>
            )
          })}
          
          {/* More (Customize) - with label */}
          <button
            onClick={() => setShowMoreMenu((open) => !open)}
            className={`flex flex-col items-center gap-0.5 py-0.5 px-0.5 rounded-lg transition-colors min-w-0 ${
              isMoreActive || showMoreMenu
                ? 'bg-[#F0F2F5] dark:bg-gray-700/50 text-gray-800 dark:text-gray-200'
                : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
            title="More"
          >
            <span className="flex items-center justify-center w-10 h-10 rounded-full flex-shrink-0">
              <FiMoreHorizontal className="w-5 h-5" />
            </span>
            <span className="text-[10px] font-medium truncate w-full text-center leading-tight">More</span>
          </button>
        </nav>

        {/* Bottom: Notification then Profile */}
        <div className="flex flex-col items-center gap-1">
          <button
            className="flex flex-col items-center gap-0.5 py-0.5 px-0.5 rounded-lg transition-colors text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 min-w-0"
            title="Notifications"
          >
            <span className="flex items-center justify-center w-10 h-10 rounded-full flex-shrink-0">
              <FiBell className="w-5 h-5" />
            </span>
            <span className="text-[10px] font-medium truncate w-full text-center leading-tight">Notifications</span>
          </button>
          {/* Profile Icon - Always visible at bottom - NO hover trigger */}
          {user ? (
          <div className="relative" ref={profileMenuRef} data-profile-menu>
            <button
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors hover:bg-gray-100 dark:hover:bg-gray-800 flex-shrink-0 ${user.avatar ? '' : 'border border-gray-300 dark:border-gray-600'}`}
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

            {/* Profile Dropdown Menu */}
            {showProfileMenu && (
              <AnimatePresence>
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  transition={{ duration: 0.15 }}
                  className="absolute bottom-full left-20 mb-2 w-64 bg-white dark:bg-[#2A2C2C] rounded-xl shadow-lg border border-gray-200/50 dark:border-gray-700/50 z-50 overflow-hidden"
                  onMouseLeave={() => setShowProfileMenu(false)}
                >
                  {/* User Info Header */}
                  <div className="px-4 py-3 border-b border-gray-200/50 dark:border-gray-700/50">
                    <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                      {user.name}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                      {user.email}
                    </p>
                  </div>

                  {/* Dark mode on/off */}
                  <div className="border-b border-gray-200/50 dark:border-gray-700/50">
                    <DarkModeMenuRow />
                  </div>

                  {/* Menu Items */}
                  <div className="py-1">
                    <button
                      onClick={() => {
                        router.push('/settings/account')
                        setShowProfileMenu(false)
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                    >
                      <FiSettings className="w-4 h-4" />
                      <span>Account</span>
                    </button>
                    <button
                      onClick={() => {
                        router.push('/settings/preferences')
                        setShowProfileMenu(false)
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                    >
                      <FiSettings className="w-4 h-4" />
                      <span>Preferences</span>
                    </button>
                    <button
                      onClick={() => {
                        router.push('/settings/personalization')
                        setShowProfileMenu(false)
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                    >
                      <FiUser className="w-4 h-4" />
                      <span>Personalization</span>
                    </button>
                    <button
                      onClick={() => {
                        router.push('/settings/assistant')
                        setShowProfileMenu(false)
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                    >
                      <FiZap className="w-4 h-4" />
                      <span>Assistant</span>
                    </button>
                    <button
                      onClick={() => {
                        router.push('/settings/shortcuts')
                        setShowProfileMenu(false)
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                    >
                      <FiZap className="w-4 h-4" />
                      <span>Shortcuts</span>
                    </button>
                    <button
                      onClick={() => {
                        router.push('/settings/notifications')
                        setShowProfileMenu(false)
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                    >
                      <FiBell className="w-4 h-4" />
                      <span>Notifications</span>
                    </button>
                    <button
                      onClick={() => {
                        router.push('/settings/connectors')
                        setShowProfileMenu(false)
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                    >
                      <FiLink2 className="w-4 h-4" />
                      <span>Connectors</span>
                    </button>
                    <button
                      onClick={() => {
                        router.push('/settings/api')
                        setShowProfileMenu(false)
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                    >
                      <FiKey className="w-4 h-4" />
                      <span>API</span>
                    </button>
                    <div className="border-t border-gray-200/50 dark:border-gray-700/50 my-1" />
                    <button
                      onClick={() => {
                        router.push('/settings/account')
                        setShowProfileMenu(false)
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                    >
                      <FiSettings className="w-4 h-4" />
                      <span>All settings</span>
                    </button>
                    <button
                      onClick={() => {
                        // Handle sign out
                        setShowProfileMenu(false)
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                    >
                      <FiLogOut className="w-4 h-4" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </motion.div>
              </AnimatePresence>
            )}
          </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="flex flex-col items-center gap-0.5 py-0.5 px-0.5 rounded-lg transition-colors text-[#21808d] dark:text-[#21808d] hover:bg-[#21808d]/10 dark:hover:bg-[#21808d]/20 min-w-0"
              title="Sign In"
            >
              <span className="flex items-center justify-center w-10 h-10 rounded-full flex-shrink-0">
                <FiUser className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-semibold truncate w-full text-center leading-tight">Sign In</span>
            </button>
          )}
        </div>

        {/* More popover with hidden sections + Customize link */}
        {showMoreMenu && (
          <div className="absolute bottom-16 left-16 ml-1 w-56 rounded-2xl bg-white dark:bg-gray-900 shadow-xl border border-gray-200/60 dark:border-gray-800/60 py-2 z-50">
            <div className="px-2 pb-1 space-y-1">
              {moreItems.length === 0 && (
                <div className="px-2 py-1.5 text-xs text-gray-500 dark:text-gray-400">
                  All sections are visible in the sidebar.
                </div>
              )}
              {moreItems.map((item) => (
                <button
                  key={item.key}
                  onClick={() => handleNavClick(item.key)}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <span className="text-gray-500 dark:text-gray-400">{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
            <div className="mt-2 pt-2 border-t border-gray-200 dark:border-gray-800">
              <button
                onClick={() => {
                  setShowMoreMenu(false)
                  setShowCustomize(true)
                }}
                className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-b-2xl"
              >
                <span>Customize Sidebar</span>
                <span className="text-xs text-gray-400 dark:text-gray-500">&rarr;</span>
              </button>
            </div>
          </div>
        )}
      </aside>

      <CustomizeNavModal
        isOpen={showCustomize}
        onClose={() => setShowCustomize(false)}
        settings={settings}
        onSettingsChange={handleSettingsChange}
      />
    </>
  )
}
