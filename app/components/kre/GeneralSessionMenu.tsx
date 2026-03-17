'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  FiUsers,
  FiFolder,
  FiChevronRight,
  FiMapPin,
  FiArchive,
  FiFlag,
  FiTrash2,
  FiFolderPlus,
} from 'react-icons/fi'
import toast from 'react-hot-toast'

interface Project {
  _id: string
  name: string
  description?: string
}

export interface GeneralSessionMenuProps {
  isOpen: boolean
  onClose: () => void
  anchorRef: React.RefObject<HTMLButtonElement | null>
  conversationId: string
  conversationTitle?: string
  pinned?: boolean
  archived?: boolean
  currentProjectId?: string | null
  onStartGroupChat: () => void
  onPin: () => void
  onArchive: () => void
  onReport: () => void
  onDelete: () => void
  onMoveToProject: (projectId: string | null) => void | Promise<void>
  onNewProject: () => void
}

export default function GeneralSessionMenu({
  isOpen,
  onClose,
  anchorRef,
  conversationId,
  conversationTitle,
  pinned = false,
  archived = false,
  currentProjectId = null,
  onStartGroupChat,
  onPin,
  onArchive,
  onReport,
  onDelete,
  onMoveToProject,
  onNewProject,
}: GeneralSessionMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)
  const [moveSubmenuOpen, setMoveSubmenuOpen] = useState(false)
  const [projects, setProjects] = useState<Project[]>([])
  const [loadingProjects, setLoadingProjects] = useState(false)
  const submenuRef = useRef<HTMLDivElement>(null)
  const closeSubmenuTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!isOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      if (
        menuRef.current && !menuRef.current.contains(e.target as Node) &&
        (!anchorRef.current || !anchorRef.current.contains(e.target as Node)) &&
        (!submenuRef.current || !submenuRef.current.contains(e.target as Node))
      ) {
        onClose()
      }
    }
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoveSubmenuOpen(false)
        onClose()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isOpen, onClose, anchorRef])

  const fetchProjects = async () => {
    if (projects.length > 0) return
    setLoadingProjects(true)
    try {
      const res = await fetch('/api/projects')
      if (res.ok) {
        const data = await res.json()
        setProjects(data.projects || [])
      }
    } catch (e) {
      console.error('Failed to fetch projects', e)
      toast.error('Failed to load projects')
    } finally {
      setLoadingProjects(false)
    }
  }

  const handleMoveHoverEnter = () => {
    if (closeSubmenuTimeoutRef.current) {
      clearTimeout(closeSubmenuTimeoutRef.current)
      closeSubmenuTimeoutRef.current = null
    }
    setMoveSubmenuOpen(true)
    fetchProjects()
  }

  const handleMoveRowLeave = () => {
    closeSubmenuTimeoutRef.current = setTimeout(() => setMoveSubmenuOpen(false), 120)
  }

  const handleSubmenuEnter = () => {
    if (closeSubmenuTimeoutRef.current) {
      clearTimeout(closeSubmenuTimeoutRef.current)
      closeSubmenuTimeoutRef.current = null
    }
    setMoveSubmenuOpen(true)
  }

  const mainMenuWidth = 200
  const submenuRightOffset = mainMenuWidth + 8

  if (!isOpen) return null

  const anchor = anchorRef.current
  const rect = anchor?.getBoundingClientRect()
  const menuTop = rect ? rect.bottom + 6 : 0
  const menuRight = rect ? window.innerWidth - rect.right : 0

  return (
    <AnimatePresence>
      <motion.div
        ref={menuRef}
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.15 }}
        className="fixed z-50 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 py-1 min-w-[200px]"
        style={{
          top: menuTop,
          right: menuRight,
        }}
      >
        <div className="flex flex-col">
          <button
            onClick={() => { onStartGroupChat(); onClose() }}
            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors w-full text-left"
          >
            <FiUsers className="w-4 h-4 flex-shrink-0" />
            <span>Start a group chat</span>
          </button>

          <div
            className="flex items-center justify-between gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors w-full text-left"
            onMouseEnter={handleMoveHoverEnter}
            onMouseLeave={handleMoveRowLeave}
          >
            <div className="flex items-center gap-3">
              <FiFolder className="w-4 h-4 flex-shrink-0" />
              <span>Move to project</span>
            </div>
            <FiChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
          </div>

          <button
            onClick={() => { onPin(); onClose() }}
            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors w-full text-left"
          >
            <FiMapPin className="w-4 h-4 flex-shrink-0" />
            <span>Pin chat</span>
          </button>

          <button
            onClick={() => { onArchive(); onClose() }}
            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors w-full text-left"
          >
            <FiArchive className="w-4 h-4 flex-shrink-0" />
            <span>Archive</span>
          </button>

          <button
            onClick={() => { onReport(); onClose() }}
            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors w-full text-left"
          >
            <FiFlag className="w-4 h-4 flex-shrink-0" />
            <span>Report</span>
          </button>

          <button
            onClick={() => { onDelete(); onClose() }}
            className="flex items-center gap-3 px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors w-full text-left"
          >
            <FiTrash2 className="w-4 h-4 flex-shrink-0" />
            <span>Delete</span>
          </button>
        </div>
      </motion.div>

      {/* Move to project submenu: separate column, starts lower than main menu */}
      <AnimatePresence>
        {moveSubmenuOpen && (
          <motion.div
            ref={submenuRef}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 8 }}
            transition={{ duration: 0.12 }}
            className="fixed z-50 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 py-1 min-w-[180px]"
            style={{
              top: menuTop + 44,
              right: menuRight + submenuRightOffset,
            }}
            onMouseEnter={handleSubmenuEnter}
            onMouseLeave={() => setMoveSubmenuOpen(false)}
          >
            <button
              onClick={async () => { await onNewProject(); onClose(); setMoveSubmenuOpen(false) }}
              className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors w-full text-left"
            >
              <FiFolderPlus className="w-4 h-4 flex-shrink-0" />
              <span>New project</span>
            </button>
            {loadingProjects ? (
              <div className="px-4 py-2 text-sm text-gray-500 dark:text-gray-400">Loading…</div>
            ) : (
              projects.map((p) => (
                <button
                  key={p._id}
                  onClick={async () => {
                    await onMoveToProject(p._id)
                    onClose()
                    setMoveSubmenuOpen(false)
                  }}
                  className={`flex items-center gap-3 px-4 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors w-full text-left ${
                    currentProjectId === p._id
                      ? 'text-[#21808d] dark:text-[#21808d]'
                      : 'text-gray-700 dark:text-gray-300'
                  }`}
                >
                  <FiFolder className="w-4 h-4 flex-shrink-0" />
                  <span className="truncate">{p.name}</span>
                </button>
              ))
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </AnimatePresence>
  )
}
