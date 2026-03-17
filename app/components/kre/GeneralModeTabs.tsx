'use client'

import { motion } from 'framer-motion'
import { FiBookOpen, FiEdit3, FiLayers, FiZap } from 'react-icons/fi'
import { PiCardsBold } from 'react-icons/pi'

export type GeneralAnswerMode = 'practice' | 'study' | 'flashcards' | 'teach'

export const MODES: Array<{
  id: GeneralAnswerMode
  label: string
  icon: JSX.Element
}> = [
  {
    id: 'practice',
    label: 'Practice test',
    icon: <FiEdit3 className="w-4 h-4" />,
  },
  {
    id: 'study',
    label: 'Study guide',
    icon: <FiLayers className="w-4 h-4" />,
  },
  {
    id: 'flashcards',
    label: 'Flashcards',
    icon: <PiCardsBold className="w-4 h-4" />,
  },
  {
    id: 'teach',
    label: 'Teach me',
    icon: <FiZap className="w-4 h-4" />,
  },
]

interface GeneralModeTabsProps {
  mode: GeneralAnswerMode | null
  onChange: (mode: GeneralAnswerMode) => void
}

export default function GeneralModeTabs({ mode, onChange }: GeneralModeTabsProps) {
  return (
    <div>
      <div className="flex space-x-2 sm:space-x-3 overflow-x-auto pb-1">
        {MODES.map((m) => {
          const isActive = mode !== null && m.id === mode
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onChange(m.id)}
              className={`px-4 py-2 text-xs sm:text-[13px] font-medium transition-all flex items-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg border ${
                isActive
                  ? 'bg-gray-100 dark:bg-gray-800 text-[#21808d] dark:text-[#21808d] border-gray-200 dark:border-gray-700 shadow-sm'
                  : 'bg-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 border-transparent hover:bg-gray-50 dark:hover:bg-gray-900'
              }`}
            >
              {m.icon}
              <span className="hidden sm:inline">{m.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

