'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { FiX, FiUsers } from 'react-icons/fi'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'

interface StartGroupChatModalProps {
  isOpen: boolean
  onClose: () => void
  domain?: string
}

export default function StartGroupChatModal({ isOpen, onClose, domain }: StartGroupChatModalProps) {
  const [isCreating, setIsCreating] = useState(false)
  const router = useRouter()

  const handleStartGroupChat = async () => {
    setIsCreating(true)
    try {
      const response = await fetch('/api/group-chats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'New group chat', domain }),
      })

      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        toast.error(data.error || 'Failed to create group chat')
        return
      }

      const { groupChat } = await response.json()
      toast.success('Group chat created!')
      onClose()
      router.push(`/group-chat/${groupChat._id}`)
    } catch (error) {
      console.error('Create group chat error:', error)
      toast.error('Failed to create group chat')
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-md p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="w-10 h-10 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
                  <FiUsers className="w-5 h-5 text-gray-600 dark:text-gray-300" />
                </div>
                <button
                  onClick={onClose}
                  className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-400"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
                Use Devmate together
              </h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
                Add people to your chats to plan, share ideas, and get creative.
              </p>

              <div className="flex items-center gap-3 justify-end">
                <button
                  onClick={onClose}
                  className="px-5 py-2.5 border border-gray-300 dark:border-gray-700 rounded-full text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleStartGroupChat}
                  disabled={isCreating}
                  className="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 rounded-full text-sm font-medium hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isCreating ? 'Creating...' : 'Start group chat'}
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

