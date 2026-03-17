'use client'

import { FiX } from 'react-icons/fi'
import { GeneralNavSettings } from './GeneralNavRail'
import { motion, AnimatePresence } from 'framer-motion'

interface CustomizeNavModalProps {
  isOpen: boolean
  onClose: () => void
  settings: GeneralNavSettings
  onSettingsChange: (settings: GeneralNavSettings) => void
}

const items: { key: keyof GeneralNavSettings; label: string }[] = [
  { key: 'discover', label: 'Discover' },
  { key: 'spaces', label: 'Spaces' },
  { key: 'finance', label: 'Finance' },
  { key: 'travel', label: 'Travel' },
  { key: 'academic', label: 'Academic' },
  { key: 'sports', label: 'Sports' },
  { key: 'patents', label: 'Patents' },
]

export default function CustomizeNavModal({ isOpen, onClose, settings, onSettingsChange }: CustomizeNavModalProps) {
  const handleToggle = (key: keyof GeneralNavSettings) => {
    onSettingsChange({ ...settings, [key]: !settings[key] })
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-50"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="fixed inset-0 z-50 flex items-center justify-center px-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 shadow-2xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Customize Sidebar</h2>
                <button
                  onClick={onClose}
                  className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-400"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                Select the items that appear in your sidebar.
              </p>

              <div className="space-y-2">
                {items.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between px-2 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    <span className="text-sm text-gray-800 dark:text-gray-200">{item.label}</span>
                    <button
                      onClick={() => handleToggle(item.key)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        settings[item.key]
                          ? 'bg-[#21808d]'
                          : 'bg-gray-300 dark:bg-gray-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                          settings[item.key] ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

