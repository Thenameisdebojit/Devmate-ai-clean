'use client'

import { useState, useRef, useEffect } from 'react'
import { FiChevronDown, FiGlobe, FiBook, FiEdit3, FiVideo, FiShare2, FiCpu } from 'react-icons/fi'
import { AnimatePresence, motion } from 'framer-motion'
import { SearchScope } from './SearchScopeSelector'

interface FocusSelectorProps {
  scope: SearchScope
  onScopeChange: (scope: SearchScope) => void
  isInsideInput?: boolean
}

const focusOptions = [
  { value: 'all' as SearchScope, label: 'All', icon: FiGlobe, description: 'Search all sources' },
  { value: 'kb' as SearchScope, label: 'Academic', icon: FiBook, description: 'Academic papers & research', badge: 'Pro' },
  { value: 'workspace' as SearchScope, label: 'Writing', icon: FiEdit3, description: 'Writing & documents' },
  { value: 'web' as SearchScope, label: 'Video', icon: FiVideo, description: 'Video content' },
  { value: 'web' as SearchScope, label: 'Social', icon: FiShare2, description: 'Social media & forums' },
  { value: 'kb' as SearchScope, label: 'Math & Science', icon: FiCpu, description: 'Math & science content', badge: 'Pro' },
]

// Helper to find option by label (since multiple options can map to same scope)
const findOptionByLabel = (label: string) => focusOptions.find(opt => opt.label === label)

export default function FocusSelector({ scope, onScopeChange, isInsideInput = false }: FocusSelectorProps) {
  const [isOpen, setIsOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  // For now, just use the first option that matches the scope
  // In the future, this could be enhanced to remember the last selected label
  const currentOption = focusOptions.find(opt => opt.value === scope) || focusOptions[0]
  const CurrentIcon = currentOption.icon

  const handleSelect = (option: typeof focusOptions[0]) => {
    onScopeChange(option.value)
    setIsOpen(false)
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[rgba(94,82,64,0.08)] dark:bg-[rgba(255,255,255,0.08)] border border-transparent hover:bg-[rgba(94,82,64,0.12)] dark:hover:bg-[rgba(255,255,255,0.12)] hover:border-[rgba(94,82,64,0.2)] dark:hover:border-[rgba(255,255,255,0.2)] transition-all duration-150 cursor-pointer"
        aria-label={`Select focus mode, currently ${currentOption.label}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
      >
        <CurrentIcon className="w-4 h-4 text-[#21808d] dark:text-[#21808d]" />
        <span className="text-[13px] font-medium text-gray-700 dark:text-gray-200">{currentOption.label}</span>
        <FiChevronDown className={`w-3 h-3 text-gray-500 dark:text-gray-400 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="absolute left-0 top-full mt-2 min-w-[220px] bg-white dark:bg-[#1F2121] border border-[rgba(94,82,64,0.12)] dark:border-[rgba(255,255,255,0.12)] rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.12)] z-50 overflow-hidden"
            >
              <div className="p-2">
                {focusOptions.map((option) => {
                  const OptionIcon = option.icon
                  const isSelected = option.value === scope
                  return (
                    <button
                      key={option.value + option.label}
                      type="button"
                      onClick={() => handleSelect(option)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors duration-100 ${
                        isSelected
                          ? 'bg-[rgba(33,128,141,0.1)] dark:bg-[rgba(33,128,141,0.2)]'
                          : 'hover:bg-[rgba(94,82,64,0.08)] dark:hover:bg-[rgba(255,255,255,0.08)]'
                      }`}
                    >
                      <OptionIcon className={`w-5 h-5 flex-shrink-0 ${isSelected ? 'text-[#21808d] dark:text-[#21808d]' : 'text-gray-500 dark:text-gray-400'}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`text-sm font-medium ${isSelected ? 'text-[#21808d] dark:text-[#21808d]' : 'text-gray-700 dark:text-gray-200'}`}>
                            {option.label}
                          </span>
                          {option.badge && (
                            <span className="px-1.5 py-0.5 text-[10px] font-semibold text-[#21808d] dark:text-[#21808d] bg-[rgba(33,128,141,0.12)] dark:bg-[rgba(33,128,141,0.2)] rounded">
                              {option.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{option.description}</p>
                      </div>
                      {isSelected && (
                        <svg className="w-4 h-4 text-[#21808d] dark:text-[#21808d] flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      )}
                    </button>
                  )
                })}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
