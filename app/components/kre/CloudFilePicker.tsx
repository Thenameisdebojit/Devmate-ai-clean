'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { FiX, FiFile, FiFileText, FiImage, FiDownload } from 'react-icons/fi'
import toast from 'react-hot-toast'

interface CloudFile {
  id: string
  name: string
  mimeType: string
  webViewLink?: string
  path?: string
  size?: number
}

interface CloudFilePickerProps {
  isOpen: boolean
  onClose: () => void
  provider: 'google_drive' | 'dropbox'
  onFilesSelected: (files: Array<{ name: string; type: string; content: string }>) => void
}

export default function CloudFilePicker({ isOpen, onClose, provider, onFilesSelected }: CloudFilePickerProps) {
  const [files, setFiles] = useState<CloudFile[]>([])
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set())
  const [isLoading, setIsLoading] = useState(false)
  const [previewFile, setPreviewFile] = useState<CloudFile | null>(null)
  const [previewContent, setPreviewContent] = useState<string | null>(null)
  const [isLoadingPreview, setIsLoadingPreview] = useState(false)

  useEffect(() => {
    if (isOpen) {
      loadFiles()
    } else {
      // Reset state when closed
      setFiles([])
      setSelectedFiles(new Set())
    }
  }, [isOpen, provider])

  const loadFiles = async () => {
    setIsLoading(true)
    try {
      const endpoint = provider === 'google_drive' 
        ? '/api/integrations/google-drive/files'
        : '/api/integrations/dropbox/files'
      
      const res = await fetch(endpoint)
      const data = await res.json()

      if (!res.ok) {
        if (res.status === 401) {
          toast.error(data.message || 'Please connect your account first', { id: 'file-picker-error' })
          onClose()
          // Trigger OAuth flow
          const authEndpoint = provider === 'google_drive'
            ? '/api/integrations/google-drive/auth'
            : '/api/integrations/dropbox/auth'
          const authRes = await fetch(authEndpoint)
          const authData = await authRes.json()
          if (authRes.ok && authData.authUrl) {
            window.location.href = authData.authUrl
          }
          return
        }
        throw new Error(data.error || 'Failed to load files')
      }

      setFiles(data.files || [])
    } catch (error: any) {
      console.error('[CloudFilePicker] Error loading files:', error)
      toast.error(error.message || 'Failed to load files', { id: 'file-picker-error' })
    } finally {
      setIsLoading(false)
    }
  }

  const toggleFileSelection = (fileId: string) => {
    setSelectedFiles(prev => {
      const next = new Set(prev)
      if (next.has(fileId)) {
        next.delete(fileId)
      } else {
        next.add(fileId)
      }
      return next
    })
  }

  const handlePreview = async (file: CloudFile) => {
    setPreviewFile(file)
    setIsLoadingPreview(true)
    setPreviewContent(null)

    try {
      const endpoint = provider === 'google_drive'
        ? '/api/integrations/google-drive/download'
        : '/api/integrations/dropbox/download'
      
      const body = provider === 'google_drive'
        ? { fileId: file.id, mimeType: file.mimeType }
        : { filePath: file.path || file.id } // Dropbox uses path, fallback to id

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Failed to load preview')
      }

      // Show preview content (truncate for large files)
      const content = data.content || ''
      const maxPreviewLength = 5000
      setPreviewContent(
        content.length > maxPreviewLength
          ? content.substring(0, maxPreviewLength) + '\n\n... (truncated)'
          : content
      )
    } catch (error: any) {
      console.error('[CloudFilePicker] Error loading preview:', error)
      toast.error(error.message || 'Failed to load preview', { id: 'file-picker-preview' })
      setPreviewContent('Preview unavailable')
    } finally {
      setIsLoadingPreview(false)
    }
  }

  const handleImport = async () => {
    if (selectedFiles.size === 0) {
      toast.error('Please select at least one file', { id: 'file-picker-import' })
      return
    }

    try {
      toast.loading(`Importing ${selectedFiles.size} file(s)...`, { id: 'file-picker-import' })
      
      const selectedFileData = files.filter(f => selectedFiles.has(f.id))
      const processedFiles: Array<{ name: string; type: string; content: string }> = []
      
      // Download actual file content
      for (const file of selectedFileData) {
        try {
          const endpoint = provider === 'google_drive'
            ? '/api/integrations/google-drive/download'
            : '/api/integrations/dropbox/download'
          
          const body = provider === 'google_drive'
            ? { fileId: file.id, mimeType: file.mimeType }
            : { filePath: file.path || file.id } // Dropbox uses path, fallback to id

          const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
          })

          const data = await res.json()

          if (res.ok && data.content) {
            processedFiles.push({
              name: data.fileName || file.name,
              type: data.mimeType || file.mimeType || 'application/octet-stream',
              content: data.content,
            })
          } else {
            console.warn(`[CloudFilePicker] Failed to download ${file.name}:`, data.error)
            // Fallback: add file with link/path
            processedFiles.push({
              name: file.name,
              type: file.mimeType || 'application/octet-stream',
              content: file.webViewLink || file.path || '',
            })
          }
        } catch (error) {
          console.error(`[CloudFilePicker] Error downloading ${file.name}:`, error)
          // Fallback: add file with link/path
          processedFiles.push({
            name: file.name,
            type: file.mimeType || 'application/octet-stream',
            content: file.webViewLink || file.path || '',
          })
        }
      }

      onFilesSelected(processedFiles)
      toast.success(`${selectedFiles.size} file(s) imported`, { id: 'file-picker-import' })
      onClose()
    } catch (error: any) {
      console.error('[CloudFilePicker] Error importing files:', error)
      toast.error('Failed to import files', { id: 'file-picker-import' })
    }
  }

  const getFileIcon = (mimeType: string) => {
    if (mimeType?.startsWith('image/')) {
      return <FiImage className="w-5 h-5 text-blue-500" />
    }
    if (mimeType === 'application/pdf') {
      return <FiFileText className="w-5 h-5 text-red-500" />
    }
    return <FiFile className="w-5 h-5 text-gray-500" />
  }

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return ''
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  if (!isOpen) return null

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        />

        {/* Modal */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="relative w-full max-w-5xl max-h-[80vh] bg-white dark:bg-[#2A2C2C] rounded-xl shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Select files from {provider === 'google_drive' ? 'Google Drive' : 'Dropbox'}
            </h2>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              <FiX className="w-5 h-5 text-gray-500 dark:text-gray-400" />
            </button>
          </div>

          {/* File List */}
          <div className="flex-1 overflow-y-auto p-4">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="w-8 h-8 border-2 border-[#21808d] border-t-transparent rounded-full animate-spin" />
              </div>
            ) : files.length === 0 ? (
              <div className="text-center py-12 text-gray-500 dark:text-gray-400">
                <p>No files found</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* File List */}
                <div className="space-y-2">
                  {files.map((file) => (
                    <div
                      key={file.id}
                      className={`flex items-center gap-3 p-3 rounded-lg border transition-colors ${
                        selectedFiles.has(file.id)
                          ? 'bg-[#21808d]/10 dark:bg-[#21808d]/20 border-[#21808d]'
                          : 'bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700'
                      }`}
                    >
                      <button
                        onClick={() => toggleFileSelection(file.id)}
                        className="flex-1 flex items-center gap-3 text-left min-w-0"
                      >
                        <div className="flex-shrink-0">
                          {getFileIcon(file.mimeType)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                            {file.name}
                          </p>
                          {file.size && (
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                              {formatFileSize(file.size)}
                            </p>
                          )}
                        </div>
                        {selectedFiles.has(file.id) && (
                          <div className="flex-shrink-0 w-5 h-5 rounded-full bg-[#21808d] flex items-center justify-center">
                            <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                          </div>
                        )}
                      </button>
                      <button
                        onClick={() => handlePreview(file)}
                        className="flex-shrink-0 p-1.5 rounded hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
                        title="Preview file"
                      >
                        <svg className="w-4 h-4 text-gray-500 dark:text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>

                {/* Preview Panel */}
                <div className="border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-800/50 p-4">
                  {previewFile ? (
                    <div className="h-full flex flex-col">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          {getFileIcon(previewFile.mimeType)}
                          <h3 className="text-sm font-medium text-gray-900 dark:text-white truncate">
                            {previewFile.name}
                          </h3>
                        </div>
                        <button
                          onClick={() => {
                            setPreviewFile(null)
                            setPreviewContent(null)
                          }}
                          className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-600"
                        >
                          <FiX className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                        </button>
                      </div>
                      <div className="flex-1 overflow-y-auto bg-white dark:bg-[#2A2C2C] rounded p-3 border border-gray-200 dark:border-gray-700">
                        {isLoadingPreview ? (
                          <div className="flex items-center justify-center py-8">
                            <div className="w-6 h-6 border-2 border-[#21808d] border-t-transparent rounded-full animate-spin" />
                          </div>
                        ) : previewContent ? (
                          <pre className="text-xs text-gray-700 dark:text-gray-300 whitespace-pre-wrap font-mono">
                            {previewContent}
                          </pre>
                        ) : (
                          <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-8">
                            Click preview icon to view file content
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="h-full flex items-center justify-center">
                      <p className="text-sm text-gray-500 dark:text-gray-400 text-center">
                        Select a file and click preview to see its content
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between p-4 border-t border-gray-200 dark:border-gray-700">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {selectedFiles.size} file(s) selected
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleImport}
                disabled={selectedFiles.size === 0}
                className="px-4 py-2 text-sm font-medium text-white bg-[#21808d] rounded-lg hover:bg-[#1a6b77] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Import {selectedFiles.size > 0 && `(${selectedFiles.size})`}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  )
}
