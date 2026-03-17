'use client'

import { useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  FiShare2, 
  FiMapPin, 
  FiArchive, 
  FiFolder, 
  FiUsers, 
  FiTrash2,
  FiChevronRight,
  FiCheck
} from 'react-icons/fi'

interface ChatContextMenuProps {
  isOpen: boolean
  onClose: () => void
  position: { x: number; y: number }
  chat: {
    _id: string
    title: string
    pinned?: boolean
    archived?: boolean
    projectId?: string | null
  }
  onShare: () => void
  onPin: () => void
  onArchive: () => void
  onMoveToProject: () => void
  onStartGroupChat: () => void
  onDelete: () => void
  showMoveToProject?: boolean
}

export default function ChatContextMenu({
  isOpen,
  onClose,
  position,
  chat,
  onShare,
  onPin,
  onArchive,
  onMoveToProject,
  onStartGroupChat,
  onDelete,
  showMoveToProject = true,
}: ChatContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isOpen) return

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose()
      }
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isOpen, onClose])

  // Adjust position to prevent overflow
  const adjustedPosition = {
    x: Math.min(position.x, window.innerWidth - 200), // 200px is approximate menu width
    y: Math.min(position.y, window.innerHeight - 300), // 300px is approximate menu height
  }

  if (!isOpen) return null

  return (
    <AnimatePresence>
      <motion.div
        ref={menuRef}
        initial={{ opacity: 0, scale: 0.95, y: -10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -10 }}
        transition={{ duration: 0.15 }}
        className="fixed z-50 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 py-1 min-w-[200px]"
        style={{
          left: `${adjustedPosition.x}px`,
          top: `${adjustedPosition.y}px`,
        }}
      >
        <div className="flex flex-col">
          {/* Share chat */}
          <button
            onClick={() => {
              onShare()
              onClose()
            }}
            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
          >
            <FiShare2 className="w-4 h-4" />
            <span>Share chat</span>
          </button>

          {/* Pin chat */}
          <button
            onClick={() => {
              onPin()
              onClose()
            }}
            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
          >
            {chat.pinned ? (
              <>
                <FiCheck className="w-4 h-4 text-[#21808d]" />
                <span className="text-[#21808d]">Pin chat</span>
              </>
            ) : (
              <>
                <FiMapPin className="w-4 h-4" />
                <span>Pin chat</span>
              </>
            )}
          </button>

          {/* Archive */}
          <button
            onClick={() => {
              onArchive()
              onClose()
            }}
            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
          >
            {chat.archived ? (
              <>
                <FiCheck className="w-4 h-4 text-[#21808d]" />
                <span className="text-[#21808d]">Archive</span>
              </>
            ) : (
              <>
                <FiArchive className="w-4 h-4" />
                <span>Archive</span>
              </>
            )}
          </button>

          {/* Move to project */}
          {showMoveToProject && (
            <button
              onClick={() => {
                onMoveToProject()
                onClose()
              }}
              className="flex items-center justify-between gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              <div className="flex items-center gap-3">
                <FiFolder className="w-4 h-4" />
                <span>Move to project</span>
              </div>
              <FiChevronRight className="w-4 h-4 text-gray-400" />
            </button>
          )}

          {/* Start a group chat */}
          <button
            onClick={() => {
              onStartGroupChat()
              onClose()
            }}
            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-not-allowed"
            disabled
            title="Coming soon"
          >
            <FiUsers className="w-4 h-4" />
            <span>Start a group chat</span>
          </button>

          {/* Divider */}
          <div className="border-t border-gray-200 dark:border-gray-700 my-1" />

          {/* Delete */}
          <button
            onClick={() => {
              onDelete()
              onClose()
            }}
            className="flex items-center gap-3 px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
          >
            <FiTrash2 className="w-4 h-4" />
            <span>Delete</span>
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  )
}
