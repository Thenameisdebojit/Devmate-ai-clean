'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

interface DomainSwitcherProps {
  currentDomain: string
  onDomainChange?: (domain: string) => void // PHASE 1: Callback for domain changes
}

const domains = [
  { id: 'general', label: 'General', icon: '🧠', route: '/domain/general' },
  { id: 'app-generator', label: 'App Generator', icon: '⚡', route: '/ide/app-generator' },
  { id: 'web-dev', label: 'Web Development', icon: '💻', route: '/domain/web-dev' },
  { id: 'ml-ai', label: 'Machine Learning / AI', icon: '🤖', route: '/domain/ml-ai' },
  { id: 'data-science', label: 'Data Science', icon: '📊', route: '/domain/data-science' },
]

export default function DomainSwitcher({ currentDomain, onDomainChange }: DomainSwitcherProps) {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const current = domains.find((d) => d.id === currentDomain) || domains[0]

  const handleDomainChange = (domain: typeof domains[0]) => {
    // Don't switch if already on this domain
    if (domain.id === currentDomain) {
      setIsOpen(false)
      return
    }

    // Debug logging (development only)
    if (process.env.NODE_ENV === 'development') {
      console.log('[DomainSwitcher] Switching domain:', { from: currentDomain, to: domain.id, route: domain.route })
    }

    // PHASE 1: Call onDomainChange callback if provided (for IDE session reset)
    if (onDomainChange) {
      onDomainChange(domain.id)
    }
    
    // Close dropdown first to prevent overlay blocking
    setIsOpen(false)
    
    // Small delay to ensure menu closes before navigation (prevents overlay blocking)
    setTimeout(() => {
      // Navigate to domain route with smooth transition (no scroll, instant)
      router.push(domain.route)
    }, 100)
  }

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 px-2 py-1.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100/50 dark:hover:bg-gray-800/50 rounded-lg transition-all duration-200"
      >
        <span className="text-base">{current.icon}</span>
        <span>{current.label}</span>
        <motion.svg
          className="w-3 h-3"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </motion.svg>
      </button>

      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="fixed inset-0 z-30"
              onClick={() => setIsOpen(false)}
              onMouseDown={(e) => {
                // Prevent backdrop from blocking clicks on dropdown items
                e.stopPropagation()
              }}
            />
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
              className="absolute top-full left-0 mt-1 w-80 bg-white dark:bg-[#2A2C2C] border border-gray-200/50 dark:border-gray-700/50 rounded-xl shadow-lg z-[60] overflow-hidden"
              onClick={(e) => {
                // Prevent clicks inside dropdown from bubbling to backdrop
                e.stopPropagation()
              }}
            >
              {domains.map((domain, index) => (
                <motion.button
                  key={domain.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.03, duration: 0.2 }}
                  onClick={() => handleDomainChange(domain)}
                  className={`w-full flex items-start gap-3 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors duration-150 ${
                    domain.id === currentDomain ? 'bg-[#21808d]/10 dark:bg-[#21808d]/20' : ''
                  }`}
                >
                  <span className="text-2xl mt-0.5">{domain.icon}</span>
                  <div className="flex-1 text-left">
                    <p className="text-sm font-medium text-gray-900 dark:text-white">
                      {domain.label}
                    </p>
                  </div>
                  {domain.id === currentDomain && (
                    <motion.svg
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="w-5 h-5 text-[#21808d] dark:text-[#21808d]"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M5 13l4 4L19 7"
                      />
                    </motion.svg>
                  )}
                </motion.button>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}

