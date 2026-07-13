'use client'

import React, { useState, useRef, useEffect } from 'react'
import { FiChevronDown, FiCpu, FiZap } from 'react-icons/fi'
import { SiOpenai, SiGoogle } from 'react-icons/si'
import { AnimatePresence, motion } from 'framer-motion'
import { useChatStore, AIModelSelection } from '@/app/store/useChatStore'

const MODEL_ORDER: AIModelSelection[] = [
  'auto',
  'gpt-5.5',
  'gpt-5.4',
  'gpt-5.2',
  'gemini-3.1-pro',
  'gemini-3-pro',
  'gemini-2.5-flash',
  'grok-4.2',
  'grok-4.1',
  'kimi-2.6',
  'kimi-k2',
  'deepseek-3',
  'meta-llama',
]

function getModelLabel(model: AIModelSelection) {
  switch (model) {
    case 'auto':
      return 'Auto (Smart)'
    case 'gpt-5.5':
      return 'GPT-5.5'
    case 'gpt-5.4':
      return 'GPT-5.4'
    case 'gpt-5.2':
      return 'GPT-5.2'
    case 'gemini-3.1-pro':
      return 'Gemini 3.1 Pro'
    case 'gemini-3-pro':
      return 'Gemini 3 Pro'
    case 'gemini-2.5-flash':
      return 'Gemini 2.5 Flash'
    case 'grok-4.2':
      return 'Grok 4.2'
    case 'grok-4.1':
      return 'Grok 4.1'
    case 'kimi-2.6':
      return 'Kimi 2.6'
    case 'kimi-k2':
      return 'Kimi K2'
    case 'deepseek-3':
      return 'DeepSeek 3'
    case 'meta-llama':
      return 'Meta Llama'
    default:
      return 'Auto (Smart)'
  }
}

function getModelIcon(model: AIModelSelection) {
  switch (model) {
    case 'auto':
      return <FiZap className="w-3 h-3" />
    case 'gpt-5.5':
    case 'gpt-5.4':
    case 'gpt-5.2':
      return <SiOpenai className="w-3 h-3 text-green-600" />
    case 'gemini-3.1-pro':
    case 'gemini-3-pro':
      return <SiGoogle className="w-3 h-3 text-blue-600" />
    case 'gemini-2.5-flash':
      return <SiGoogle className="w-3 h-3 text-blue-500" />
    case 'grok-4.2':
    case 'grok-4.1':
      return <FiCpu className="w-3 h-3 text-rose-500" />
    case 'kimi-2.6':
    case 'kimi-k2':
      return <FiCpu className="w-3 h-3 text-orange-500" />
    case 'deepseek-3':
      return <FiCpu className="w-3 h-3 text-cyan-500" />
    case 'meta-llama':
      return <FiCpu className="w-3 h-3 text-indigo-500" />
    default:
      return <FiZap className="w-3 h-3" />
  }
}

function getModelDescription(model: AIModelSelection): string {
  switch (model) {
    case 'auto':
      return 'Best model for the task'
    case 'gpt-5.5':
      return 'Latest OpenAI - Cutting edge'
    case 'gpt-5.4':
      return 'OpenAI GPT-5.4 - Advanced'
    case 'gpt-5.2':
      return 'OpenAI GPT-5.2 - Reliable'
    case 'gemini-3.1-pro':
      return 'Latest Google AI Pro'
    case 'gemini-3-pro':
      return 'Google Gemini 3 Pro'
    case 'gemini-2.5-flash':
      return 'Fast & efficient'
    case 'grok-4.2':
      return 'Latest xAI - Cutting edge'
    case 'grok-4.1':
      return 'xAI Grok 4.1 - Intelligent'
    case 'kimi-2.6':
      return 'Moonshot Kimi 2.6'
    case 'kimi-k2':
      return 'Moonshot AI - Kimi K2'
    case 'deepseek-3':
      return 'DeepSeek 3 - Advanced'
    case 'meta-llama':
      return 'Meta Llama - Open source'
    default:
      return 'Best model for the task'
  }
}

interface KREModelSelectorProps {
  isInsideInput?: boolean
}

export default function KREModelSelector({ isInsideInput = false }: KREModelSelectorProps = {}) {
  const { selectedModel, setSelectedModel, getThinkingForModel, setThinkingForModel } = useChatStore()
  const [isOpen, setIsOpen] = useState(false)
  const [openMenuUp, setOpenMenuUp] = useState(false)
  const [pendingModel, setPendingModel] = useState<AIModelSelection | null>(null)
  const dropdownRef = useRef<HTMLDivElement | null>(null)
  const effectiveSelection = pendingModel ?? selectedModel

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
        setPendingModel(null)
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  const handleToggleOpen = () => {
    if (isInsideInput && dropdownRef.current) {
      const rect = dropdownRef.current.getBoundingClientRect()
      const midY = (rect.top + rect.bottom) / 2
      setOpenMenuUp(midY > window.innerHeight * 0.6)
    }
    setIsOpen((v) => !v)
  }

  const handleSelect = (model: AIModelSelection) => {
    if (model === 'auto') {
      setSelectedModel('auto')
      setPendingModel(null)
      setIsOpen(false)
      return
    }
    if (pendingModel === model) {
      setSelectedModel(model)
      setThinkingForModel(model, false)
      setPendingModel(null)
      setIsOpen(false)
      return
    }
    setPendingModel(model)
  }

  const handleConfirmThinking = () => {
    if (pendingModel && pendingModel !== 'auto') {
      setSelectedModel(pendingModel)
      setThinkingForModel(pendingModel, true)
      setPendingModel(null)
      setIsOpen(false)
    }
  }

  const currentModel = MODEL_ORDER.find(m => m === selectedModel) || MODEL_ORDER[0]

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={handleToggleOpen}
        className={isInsideInput
          ? "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
          : "inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
        }
      >
        {isInsideInput ? (
          <>
            <span className="text-[11px]">{getModelLabel(selectedModel)}</span>
            <FiChevronDown className={`w-2.5 h-2.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </>
        ) : (
          <>
            <span>{getModelIcon(selectedModel)}</span>
            <span className="hidden sm:inline">
              {selectedModel !== 'auto' && getThinkingForModel(selectedModel)
                ? `${getModelLabel(selectedModel)} Thinking`
                : getModelLabel(selectedModel)}
            </span>
            <FiChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => { setIsOpen(false); setPendingModel(null); }} />
            <motion.div
              initial={{ opacity: 0, y: isInsideInput ? (openMenuUp ? 10 : -10) : -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: isInsideInput ? (openMenuUp ? 10 : -10) : -10 }}
              className={`absolute right-0 w-44 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg z-50 overflow-hidden ${
                isInsideInput ? (openMenuUp ? 'bottom-full mb-2' : 'top-full mt-2') : 'mt-2'
              }`}
            >
              <div className="py-1 max-h-[280px] overflow-y-auto">
                {MODEL_ORDER.map((model) => {
                  const isActive = effectiveSelection === model
                  return (
                    <React.Fragment key={model}>
                      <button
                        type="button"
                        onClick={() => handleSelect(model)}
                        className={`w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-left transition-colors ${
                          isActive
                            ? 'bg-[#21808d]/10 dark:bg-[#21808d]/20 text-[#21808d] dark:text-[#21808d]'
                            : 'text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50'
                        }`}
                      >
                        <span className={`${isActive ? 'text-[#21808d] dark:text-[#21808d]' : 'text-gray-500 dark:text-gray-400'} flex-shrink-0`}>
                          {getModelIcon(model)}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate text-xs">{getModelLabel(model)}</div>
                        </div>
                        {isActive && !pendingModel && (
                          <svg className="w-3 h-3 text-[#21808d] dark:text-[#21808d] flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                          </svg>
                        )}
                        {isActive && pendingModel && (
                          <span className="text-[10px] text-gray-500 dark:text-gray-400 flex-shrink-0">Tap again for normal</span>
                        )}
                      </button>
                      {isActive && model !== 'auto' && (
                        <div className="px-2 py-1.5 border-b border-gray-200/60 dark:border-gray-700/60">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-gray-600 dark:text-gray-400">Thinking</span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={getThinkingForModel(effectiveSelection)}
                              onClick={() => {
                                const next = !getThinkingForModel(effectiveSelection)
                                setThinkingForModel(effectiveSelection, next)
                                if (next && pendingModel) handleConfirmThinking()
                              }}
                              className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#21808d]/30 ${
                                getThinkingForModel(effectiveSelection) ? 'bg-[#21808d]' : 'bg-gray-200 dark:bg-gray-600'
                              }`}
                            >
                              <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition ${getThinkingForModel(effectiveSelection) ? 'translate-x-4' : 'translate-x-0.5'}`} />
                            </button>
                          </div>
                        </div>
                      )}
                    </React.Fragment>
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

