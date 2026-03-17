'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { FiX, FiFolder, FiFolderPlus, FiCheck } from 'react-icons/fi'
import toast from 'react-hot-toast'

interface Project {
  _id: string
  name: string
  description?: string
}

interface MoveToProjectModalProps {
  isOpen: boolean
  onClose: () => void
  chatId: string
  currentProjectId?: string | null
  onMoveComplete: () => void
}

export default function MoveToProjectModal({
  isOpen,
  onClose,
  chatId,
  currentProjectId,
  onMoveComplete,
}: MoveToProjectModalProps) {
  const [projects, setProjects] = useState<Project[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingProjects, setIsLoadingProjects] = useState(false)
  const [showNewProject, setShowNewProject] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')

  useEffect(() => {
    if (isOpen) {
      fetchProjects()
    }
  }, [isOpen])

  const fetchProjects = async () => {
    setIsLoadingProjects(true)
    try {
      const response = await fetch('/api/projects')
      if (response.ok) {
        const data = await response.json()
        setProjects(data.projects || [])
      }
    } catch (error) {
      console.error('Failed to fetch projects:', error)
    } finally {
      setIsLoadingProjects(false)
    }
  }

  const handleMoveToProject = async (projectId: string | null) => {
    setIsLoading(true)
    try {
      const response = await fetch(`/api/chats/${chatId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: projectId || null }),
      })

      if (response.ok) {
        toast.success(projectId ? 'Chat moved to project' : 'Chat removed from project')
        onMoveComplete()
        onClose()
      } else {
        const data = await response.json()
        toast.error(data.error || 'Failed to move chat')
      }
    } catch (error) {
      console.error('Move chat error:', error)
      toast.error('Failed to move chat')
    } finally {
      setIsLoading(false)
    }
  }

  const handleCreateAndMove = async () => {
    if (!newProjectName.trim()) {
      toast.error('Project name is required')
      return
    }

    setIsLoading(true)
    try {
      // Create project
      const createResponse = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newProjectName.trim() }),
      })

      if (!createResponse.ok) {
        const data = await createResponse.json()
        throw new Error(data.error || 'Failed to create project')
      }

      const { project } = await createResponse.json()

      // Move chat to new project
      const moveResponse = await fetch(`/api/chats/${chatId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: project._id }),
      })

      if (moveResponse.ok) {
        toast.success('Project created and chat moved')
        onMoveComplete()
        onClose()
        setShowNewProject(false)
        setNewProjectName('')
      } else {
        const data = await moveResponse.json()
        throw new Error(data.error || 'Failed to move chat')
      }
    } catch (error: any) {
      console.error('Create and move error:', error)
      toast.error(error.message || 'Failed to create project and move chat')
    } finally {
      setIsLoading(false)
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
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Move to project</h2>
                <button
                  onClick={onClose}
                  className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-400"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              {showNewProject ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Project Name *
                    </label>
                    <input
                      type="text"
                      value={newProjectName}
                      onChange={(e) => setNewProjectName(e.target.value)}
                      placeholder="e.g., Web Development"
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#21808d]"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleCreateAndMove()
                        }
                      }}
                    />
                  </div>
                  <div className="flex gap-3 pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewProject(false)
                        setNewProjectName('')
                      }}
                      className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleCreateAndMove}
                      disabled={isLoading || !newProjectName.trim()}
                      className="flex-1 px-4 py-2 bg-[#21808d] text-white rounded-lg hover:bg-[#1a6b77] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isLoading ? 'Creating...' : 'Create & Move'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 max-h-[400px] overflow-y-auto">
                  {/* Remove from project option */}
                  <button
                    onClick={() => handleMoveToProject(null)}
                    disabled={isLoading || currentProjectId === null}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg border transition-colors ${
                      currentProjectId === null
                        ? 'bg-[#21808d]/10 dark:bg-[#21808d]/20 border-[#21808d]'
                        : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'
                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                    {currentProjectId === null && <FiCheck className="w-5 h-5 text-[#21808d]" />}
                    <FiFolder className="w-5 h-5 text-gray-400" />
                    <span className="flex-1 text-left text-sm font-medium text-gray-700 dark:text-gray-300">
                      No project
                    </span>
                  </button>

                  {/* Existing projects */}
                  {isLoadingProjects ? (
                    <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                      Loading projects...
                    </div>
                  ) : projects.length === 0 ? (
                    <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                      No projects yet
                    </div>
                  ) : (
                    projects.map((project) => (
                      <button
                        key={project._id}
                        onClick={() => handleMoveToProject(project._id)}
                        disabled={isLoading || currentProjectId === project._id}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg border transition-colors ${
                          currentProjectId === project._id
                            ? 'bg-[#21808d]/10 dark:bg-[#21808d]/20 border-[#21808d]'
                            : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                      >
                        {currentProjectId === project._id && (
                          <FiCheck className="w-5 h-5 text-[#21808d]" />
                        )}
                        <FiFolder className="w-5 h-5 text-gray-400" />
                        <div className="flex-1 text-left">
                          <div className="text-sm font-medium text-gray-700 dark:text-gray-300">
                            {project.name}
                          </div>
                          {project.description && (
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                              {project.description}
                            </div>
                          )}
                        </div>
                      </button>
                    ))
                  )}

                  {/* Create new project button */}
                  <button
                    onClick={() => setShowNewProject(true)}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-lg border border-dashed border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors text-gray-600 dark:text-gray-400"
                  >
                    <FiFolderPlus className="w-5 h-5" />
                    <span className="text-sm font-medium">Create new project</span>
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
