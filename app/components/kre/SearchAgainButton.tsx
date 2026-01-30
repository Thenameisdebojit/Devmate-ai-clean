/**
 * Search Again Button
 * Re-run search button component
 */

'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'

interface SearchAgainButtonProps {
  onSearchAgain: () => void | Promise<void>
  isLoading?: boolean
  className?: string
}

export default function SearchAgainButton({
  onSearchAgain,
  isLoading = false,
  className = '',
}: SearchAgainButtonProps) {
  const [isHovered, setIsHovered] = useState(false)

  return (
    <button
      onClick={onSearchAgain}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      disabled={isLoading}
      className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    >
      {isLoading ? (
        <>
          <div className="w-4 h-4 border-2 border-indigo-600 dark:border-indigo-400 border-t-transparent rounded-full animate-spin" />
          <span>Searching...</span>
        </>
      ) : (
        <>
          <motion.svg
            animate={{ rotate: isHovered ? 180 : 0 }}
            transition={{ duration: 0.3 }}
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </motion.svg>
          <span>Search Again</span>
        </>
      )}
    </button>
  )
}
