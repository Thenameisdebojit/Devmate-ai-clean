'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { FiChevronDown, FiChevronRight, FiFolder, FiTrash2, FiEdit2, FiMoreHorizontal, FiMapPin } from 'react-icons/fi'
import toast from 'react-hot-toast'

interface ProjectItemProps {
  project: {
    _id: string
    name: string
    description?: string
    color?: string
  }
  chats: Array<{
    _id: string
    title: string
    pinned?: boolean
    updatedAt?: string
    createdAt?: string
  }>
  currentChatId: string | null
  onLoadChat: (chatId: string) => void
  onDeleteChat: (chatId: string) => void
  onDeleteProject: (projectId: string) => void
  onEditProject: (projectId: string, name: string, description?: string) => void
  isCompact?: boolean
}

export default function ProjectItem({
  project,
  chats,
  currentChatId,
  onLoadChat,
  onDeleteChat,
  onDeleteProject,
  onEditProject,
  isCompact = false,
}: ProjectItemProps) {
  const [isExpanded, setIsExpanded] = useState(true)
  const [showMenu, setShowMenu] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [editName, setEditName] = useState(project.name)
  const [editDescription, setEditDescription] = useState(project.description || '')

  const handleDeleteProject = async () => {
    if (!confirm(`Delete project "${project.name}"? All chats will be moved to unassigned.`)) return
    onDeleteProject(project._id)
  }

  const handleSaveEdit = async () => {
    if (!editName.trim()) {
      toast.error('Project name is required')
      return
    }

    try {
      const response = await fetch(`/api/projects/${project._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editName.trim(), description: editDescription.trim() }),
      })

      if (response.ok) {
        onEditProject(project._id, editName.trim(), editDescription.trim())
        setIsEditing(false)
        toast.success('Project updated')
      } else {
        toast.error('Failed to update project')
      }
    } catch (error) {
      toast.error('Failed to update project')
    }
  }

  if (isCompact) {
    return (
      <div className="relative">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors group"
          title={project.name}
        >
          <FiFolder className="w-4 h-4 text-gray-500 dark:text-gray-400 flex-shrink-0" />
          {isExpanded ? (
            <FiChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
          ) : (
            <FiChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
          )}
        </button>
      </div>
    )
  }

  return (
    <div className="mb-1">
      <div className="flex items-center gap-2 group">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="flex-1 flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
        >
          {isExpanded ? (
            <FiChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
          ) : (
            <FiChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
          )}
          <FiFolder className="w-4 h-4 text-gray-500 dark:text-gray-400 flex-shrink-0" />
          {isEditing ? (
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onBlur={handleSaveEdit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveEdit()
                if (e.key === 'Escape') {
                  setIsEditing(false)
                  setEditName(project.name)
                  setEditDescription(project.description || '')
                }
              }}
              className="flex-1 px-2 py-0.5 text-sm border border-[#21808d] rounded bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none"
              autoFocus
            />
          ) : (
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300 truncate flex-1 text-left">
              {project.name}
            </span>
          )}
        </button>
        <div className="relative">
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition-opacity"
          >
            <FiMoreHorizontal className="w-4 h-4 text-gray-400" />
          </button>
          {showMenu && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setShowMenu(false)}
              />
              <div className="absolute right-0 top-8 z-20 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg py-1 min-w-[120px]">
                <button
                  onClick={() => {
                    setIsEditing(true)
                    setShowMenu(false)
                  }}
                  className="w-full px-3 py-2 text-left text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2"
                >
                  <FiEdit2 className="w-4 h-4" />
                  Edit
                </button>
                <button
                  onClick={() => {
                    handleDeleteProject()
                    setShowMenu(false)
                  }}
                  className="w-full px-3 py-2 text-left text-sm text-red-600 dark:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2"
                >
                  <FiTrash2 className="w-4 h-4" />
                  Delete
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="ml-6 mt-1 space-y-0.5"
          >
            {chats.length === 0 ? (
              <p className="text-xs text-gray-400 dark:text-gray-500 px-2 py-1">No chats</p>
            ) : (
              chats.map((chat) => {
                const chatDate = chat.updatedAt || chat.createdAt
                const dateStr = chatDate ? new Date(chatDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''
                return (
                  <div
                    key={chat._id}
                    onClick={() => onLoadChat(chat._id)}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer transition-all group ${
                      currentChatId === chat._id
                        ? 'bg-[#21808d]/10 dark:bg-[#21808d]/20'
                        : 'hover:bg-gray-100 dark:hover:bg-gray-800'
                    }`}
                  >
                    <FiFolder className={`w-3.5 h-3.5 flex-shrink-0 ${
                      currentChatId === chat._id
                        ? 'text-[#21808d]'
                        : 'text-gray-400'
                    }`} />
                    {chat.pinned && (
                      <FiMapPin className="w-3.5 h-3.5 text-gray-900 dark:text-gray-100 flex-shrink-0" />
                    )}
                    <span className={`text-xs truncate flex-1 ${
                      currentChatId === chat._id
                        ? 'text-[#21808d] font-medium'
                        : 'text-gray-600 dark:text-gray-300'
                    }`}>
                      {chat.title}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        onDeleteChat(chat._id)
                      }}
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition-opacity"
                    >
                      <FiTrash2 className="w-3 h-3 text-gray-400 hover:text-red-500" />
                    </button>
                  </div>
                )
              })
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
