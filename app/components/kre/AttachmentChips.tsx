'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { FiX, FiFile, FiImage, FiFileText } from 'react-icons/fi'

interface AttachmentFile {
  name: string
  type: string
  size?: number
  preview?: string
}

interface AttachmentChipsProps {
  files: AttachmentFile[]
  onRemove: (index: number) => void
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function getFileIcon(type: string) {
  if (type.startsWith('image/')) {
    return <FiImage className="w-5 h-5" />
  }
  if (type.includes('pdf') || type.includes('document')) {
    return <FiFileText className="w-5 h-5" />
  }
  return <FiFile className="w-5 h-5" />
}

export default function AttachmentChips({ files, onRemove }: AttachmentChipsProps) {
  if (files.length === 0) return null

  return (
    <div className="flex flex-wrap gap-2 mb-3">
      <AnimatePresence>
        {files.map((file, index) => (
          <motion.div
            key={index}
            initial={{ opacity: 0, scale: 0.8, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 8 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="inline-flex items-center gap-2 px-3 py-2 bg-[#FFFFFE] dark:bg-[#1F2121] border border-[rgba(94,82,64,0.12)] dark:border-[rgba(255,255,255,0.12)] rounded-lg max-w-[280px] group"
          >
            <span className="text-gray-500 dark:text-gray-400 flex-shrink-0">
              {getFileIcon(file.type)}
            </span>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium text-gray-700 dark:text-gray-200 truncate">
                {file.name}
              </div>
              {file.size && (
                <div className="text-[11px] text-gray-500 dark:text-gray-400">
                  {formatFileSize(file.size)}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onRemove(index)}
              className="w-5 h-5 rounded flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-[rgba(192,21,47,0.1)] hover:text-[#C0152F] transition-colors opacity-0 group-hover:opacity-100 flex-shrink-0"
              aria-label={`Remove ${file.name}`}
            >
              <FiX className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
