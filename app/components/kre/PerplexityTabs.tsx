/**
 * Perplexity-Style Tabs Component
 * Answer / Links / Images navigation
 */

'use client'

import { motion } from 'framer-motion'

export type TabType = 'answer' | 'links' | 'images'

interface PerplexityTabsProps {
  activeTab: TabType
  onTabChange: (tab: TabType) => void
  linkCount?: number
  imageCount?: number
}

export default function PerplexityTabs({
  activeTab,
  onTabChange,
  linkCount = 0,
  imageCount = 0,
}: PerplexityTabsProps) {
  const tabs: Array<{ id: TabType; label: string; icon: JSX.Element; count?: number }> = [
    {
      id: 'answer',
      label: 'Answer',
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          />
        </svg>
      ),
    },
    {
      id: 'links',
      label: 'Links',
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-5.656-5.657l1.102-1.101m0 0l4-4m-4 4l4 4m5.656-8.485l-4-4a4 4 0 00-5.656 5.656l4 4a4 4 0 005.656-5.656z"
          />
        </svg>
      ),
      count: linkCount,
    },
    {
      id: 'images',
      label: 'Images',
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
      ),
      count: imageCount,
    },
  ]

  return (
    <div className="flex space-x-1 overflow-x-auto">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id
        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`
              relative px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium transition-colors
              flex items-center gap-1.5 sm:gap-2 whitespace-nowrap
              ${
                isActive
                  ? 'text-[#21808d] dark:text-[#21808d]'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }
            `}
          >
            {tab.icon}
            <span className="hidden sm:inline">{tab.label}</span>
            {tab.count !== undefined && tab.count > 0 && (
              <span
                className={`
                  ml-0.5 sm:ml-1 px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-xs rounded-full
                  ${
                    isActive
                      ? 'bg-[#21808d]/10 dark:bg-[#21808d]/20 text-[#21808d] dark:text-[#21808d]'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                  }
                `}
              >
                {tab.count}
              </span>
            )}
            {isActive && (
              <motion.div
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#21808d]"
                layoutId="activeTab"
                initial={false}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            )}
          </button>
        )
      })}
    </div>
  )
}
