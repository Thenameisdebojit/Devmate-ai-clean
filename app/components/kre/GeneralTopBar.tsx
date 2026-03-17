'use client'

import { useRef, useState } from 'react'
import DomainSwitcher from '@/components/ide/DomainSwitcher'
import PerplexityTabs, { TabType } from './PerplexityTabs'
import GeneralSessionMenu, { GeneralSessionMenuProps } from './GeneralSessionMenu'
import { FiMoreHorizontal } from 'react-icons/fi'
import ShareButton from '@/app/components/ShareButton'

interface GeneralTopBarProps {
  currentDomain: string
  activeTab?: TabType
  onTabChange?: (tab: TabType) => void
  linkCount?: number
  imageCount?: number
  showTabs?: boolean
  /** When true, show Share button and 3-dot menu (only when chat session has started) */
  showShareAndMenu?: boolean
  onShareClick?: () => void
  /** Props for the 3-dot session menu (required when showShareAndMenu is true) */
  sessionMenuProps?: Omit<GeneralSessionMenuProps, 'isOpen' | 'onClose' | 'anchorRef'>
}

export default function GeneralTopBar({
  currentDomain,
  activeTab = 'answer',
  onTabChange,
  linkCount = 0,
  imageCount = 0,
  showTabs = false,
  showShareAndMenu = false,
  onShareClick,
  sessionMenuProps,
}: GeneralTopBarProps) {
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false)
  const threeDotRef = useRef<HTMLButtonElement>(null)

  return (
    <div className="flex-shrink-0 sticky top-0 z-40 border-b border-gray-200/30 dark:border-gray-800/30 bg-[#FCFCF9]/95 dark:bg-[#1F2121]/95 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14">
          {/* Left: Domain Switcher */}
          <div className="flex items-center gap-2 min-w-0 flex-shrink">
            <DomainSwitcher
              currentDomain={currentDomain}
            />
          </div>

          {/* Center: Mode Tabs (only show when there are results) */}
          {showTabs && onTabChange && (
            <div className="flex-1 flex justify-center min-w-0 px-2">
              <PerplexityTabs
                activeTab={activeTab}
                onTabChange={onTabChange}
                linkCount={linkCount}
                imageCount={imageCount}
              />
            </div>
          )}

          {/* Right: 3-dot menu (left), Share button (right, like Perplexity). Theme is in account menu. */}
          <div className="flex items-center gap-2 flex-shrink-0 justify-end">
            {showShareAndMenu && (
              <>
                <button
                  ref={threeDotRef}
                  type="button"
                  onClick={() => setSessionMenuOpen((o) => !o)}
                  className="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                  aria-label="More options"
                >
                  <FiMoreHorizontal className="w-5 h-5" />
                </button>
                <ShareButton onClick={onShareClick} />
              </>
            )}
          </div>
        </div>
      </div>

      {showShareAndMenu && sessionMenuProps && (
        <GeneralSessionMenu
          isOpen={sessionMenuOpen}
          onClose={() => setSessionMenuOpen(false)}
          anchorRef={threeDotRef}
          {...sessionMenuProps}
        />
      )}
    </div>
  )
}
