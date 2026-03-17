'use client'

import { useState, useRef, useEffect, useLayoutEffect } from 'react'
import { useRouter } from 'next/navigation'
import { FiCloud, FiLink2, FiUpload, FiChevronRight, FiChevronDown } from 'react-icons/fi'
import { motion, AnimatePresence } from 'framer-motion'
import toast from 'react-hot-toast'
import CloudFilePicker from './CloudFilePicker'
import AudioUploadResultPanel, { type AudioUploadResultData } from './AudioUploadResultPanel'

interface ProcessedFile {
  name: string
  type: string
  content: string
}

interface IndexedFileInfo {
  name: string
  type: 'audio' | 'pdf' | 'image'
  docId?: string
}

interface GeneralConnectorsMenuProps {
  onFilesProcessed?: (files: ProcessedFile[]) => void
  /** Called when an audio/pdf/image upload finishes indexing successfully. */
  onIndexed?: (info: IndexedFileInfo) => void
  isInsideInput?: boolean
  /** When true, menu opens upward if chatbox is in lower half of viewport, downward if in center (all domains) */
  positionMenuByViewport?: boolean
}

export default function GeneralConnectorsMenu({ onFilesProcessed, onIndexed, isInsideInput = false, positionMenuByViewport = false }: GeneralConnectorsMenuProps) {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [openMenuUp, setOpenMenuUp] = useState(false)
  const [activePanel, setActivePanel] = useState<'cloud' | 'connectors' | 'more' | null>(null)
  const [showFilePicker, setShowFilePicker] = useState(false)
  const [filePickerProvider, setFilePickerProvider] = useState<'google_drive' | 'dropbox' | null>(null)
  const [connectionStatus, setConnectionStatus] = useState<{
    google_drive: boolean
    dropbox: boolean
  }>({ google_drive: false, dropbox: false })
  const [audioUploadResult, setAudioUploadResult] = useState<AudioUploadResultData | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const dropdownRef = useRef<HTMLDivElement | null>(null)

  // Load connection status on mount and when menu opens
  useEffect(() => {
    if (isOpen) {
      loadConnectionStatus()
    }
  }, [isOpen])

  // Check for OAuth success in URL params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const success = params.get('success')
    const error = params.get('error')

    if (success === 'google_drive_connected') {
      toast.success('Google Drive connected successfully', { id: 'oauth-success' })
      window.history.replaceState({}, '', window.location.pathname)
      setConnectionStatus(prev => ({ ...prev, google_drive: true }))
      setFilePickerProvider('google_drive')
      setShowFilePicker(true)
    } else if (success === 'dropbox_connected') {
      toast.success('Dropbox connected successfully', { id: 'oauth-success' })
      window.history.replaceState({}, '', window.location.pathname)
      setConnectionStatus(prev => ({ ...prev, dropbox: true }))
      setFilePickerProvider('dropbox')
      setShowFilePicker(true)
    } else if (error) {
      toast.error('Connection failed. Please try again.', { id: 'oauth-error' })
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [])

  const loadConnectionStatus = async () => {
    try {
      const res = await fetch('/api/integrations/status')
      const data = await res.json()
      if (res.ok && data.status) {
        setConnectionStatus({
          google_drive: data.status.google_drive?.connected || false,
          dropbox: data.status.dropbox?.connected || false,
        })
      }
    } catch (error) {
      console.error('[GeneralConnectorsMenu] Error loading connection status:', error)
    }
  }

  const handleDisconnect = async (provider: 'google_drive' | 'dropbox') => {
    try {
      toast.loading(`Disconnecting ${provider === 'google_drive' ? 'Google Drive' : 'Dropbox'}...`, { id: 'disconnect' })
      
      const endpoint = provider === 'google_drive'
        ? '/api/integrations/google-drive/disconnect'
        : '/api/integrations/dropbox/disconnect'

      const res = await fetch(endpoint, { method: 'POST' })
      const data = await res.json()

      if (res.ok) {
        toast.success(`${provider === 'google_drive' ? 'Google Drive' : 'Dropbox'} disconnected`, { id: 'disconnect' })
        setConnectionStatus(prev => ({ ...prev, [provider]: false }))
      } else {
        throw new Error(data.error || 'Failed to disconnect')
      }
    } catch (error: any) {
      console.error('[GeneralConnectorsMenu] Error disconnecting:', error)
      toast.error(error.message || 'Failed to disconnect', { id: 'disconnect' })
    }
  }

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
        setActivePanel('cloud')
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  // When positionMenuByViewport: open upward only when trigger is in bottom 40% of viewport; else open downward (center/upper).
  const LOWER_THRESHOLD = 0.6 // open up only when trigger center is below 60% of viewport height
  const measureOpenUp = () => {
    if (!dropdownRef.current) return
    const rect = dropdownRef.current.getBoundingClientRect()
    const midY = (rect.top + rect.bottom) / 2
    setOpenMenuUp(midY > window.innerHeight * LOWER_THRESHOLD)
  }
  useLayoutEffect(() => {
    if (isOpen && positionMenuByViewport) measureOpenUp()
  }, [isOpen, positionMenuByViewport])

  const handleToggleOpen = () => {
    if (positionMenuByViewport) measureOpenUp()
    setIsOpen((o) => !o)
  }

  const handleLocalUploadClick = () => {
    fileInputRef.current?.click()
    // Keep menu open until files are selected so the hidden input
    // stays mounted and can receive the change event.
  }

  const isAudioFile = (file: File) => {
    const t = file.type?.toLowerCase() || ''
    const n = file.name?.toLowerCase() || ''
    return t.startsWith('audio/') || /\.(mp3|wav|webm|m4a|ogg|flac)$/.test(n)
  }

  const isPdfFile = (file: File) => {
    const t = file.type?.toLowerCase() || ''
    const n = file.name?.toLowerCase() || ''
    return t === 'application/pdf' || n.endsWith('.pdf')
  }

  const isImageFile = (file: File) => {
    const t = file.type?.toLowerCase() || ''
    const n = file.name?.toLowerCase() || ''
    return t.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp)$/.test(n)
  }

  const pollUploadStatus = async (docId: string, filename: string): Promise<AudioUploadResultData> => {
    const maxAttempts = 120
    for (let i = 0; i < maxAttempts; i++) {
      const res = await fetch(`/api/kre/upload/status/${docId}`)
      if (!res.ok) {
        if (res.status === 404) continue
        throw new Error('Failed to get status')
      }
      const data = await res.json()
      if (data.status === 'completed') {
        return {
          docId,
          filename,
          status: 'completed',
          summary: data.summary,
          action_items: data.action_items,
          diarized_segments: data.diarized_segments,
        }
      }
      if (data.status === 'failed') {
        return {
          docId,
          filename,
          status: 'failed',
          error: data.error || 'Processing failed',
        }
      }
      await new Promise((r) => setTimeout(r, 2000))
    }
    return {
      docId,
      filename,
      status: 'failed',
      error: 'Processing timed out',
    }
  }

  /** Poll KRE upload status until completed/failed (for PDF/image indexing). Returns status and optional error message. */
  const pollKreDocStatus = async (
    docId: string,
    maxAttempts = 60
  ): Promise<{ status: 'completed' | 'failed' | 'timeout'; error?: string }> => {
    for (let i = 0; i < maxAttempts; i++) {
      const res = await fetch(`/api/kre/upload/status/${docId}`)
      if (!res.ok) {
        if (res.status === 404) {
          await new Promise((r) => setTimeout(r, 2000))
          continue
        }
        const data = await res.json().catch(() => ({}))
        return { status: 'failed', error: (data as { error?: string }).error || 'Status check failed' }
      }
      const data = await res.json()
      if (data.status === 'completed') return { status: 'completed' }
      if (data.status === 'failed') {
        return { status: 'failed', error: (data as { error?: string }).error || 'Indexing failed' }
      }
      await new Promise((r) => setTimeout(r, 2000))
    }
    return { status: 'timeout' }
  }

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files
    if (!files || files.length === 0) return

    // Close the menu once the user has actually picked files
    setIsOpen(false)

    const fileList = Array.from(files)
    const audioFiles = fileList.filter(isAudioFile)
    const pdfFiles = fileList.filter(isPdfFile)
    const imageFiles = fileList.filter((f) => isImageFile(f))
    const otherFiles = fileList.filter(
      (f) => !isAudioFile(f) && !isPdfFile(f) && !isImageFile(f)
    )

    try {
      if (audioFiles.length > 0) {
        toast.loading(`Uploading ${audioFiles.length} audio file(s)...`, { id: 'file-upload' })
        for (const file of audioFiles) {
          const formData = new FormData()
          formData.append('file', file)
          formData.append('doc_type', 'audio')
          const uploadRes = await fetch('/api/kre/upload/file', { method: 'POST', body: formData })
          const uploadData = await uploadRes.json()
          if (uploadRes.status === 503) {
            toast.error('Audio upload not configured (UPLOAD_SERVICE_URL)', { id: 'file-upload' })
            break
          }
          if (!uploadRes.ok) {
            toast.error(uploadData.error || 'Audio upload failed', { id: 'file-upload' })
            continue
          }
          const docId = uploadData.doc_id
          if (!docId) continue
          toast.loading(`Processing ${file.name}...`, { id: 'file-upload' })
          const result = await pollUploadStatus(docId, file.name)
          setAudioUploadResult(result)
          if (result.status === 'completed') {
            toast.success('Audio processed: summary and transcript ready', { id: 'file-upload' })
            if (onIndexed) {
              onIndexed({ name: file.name, type: 'audio', docId })
            }
          } else {
            toast.error(result.error || 'Processing failed', { id: 'file-upload' })
          }
        }
      }

      if (pdfFiles.length > 0) {
        toast.loading(`Uploading ${pdfFiles.length} PDF(s) for search...`, { id: 'file-upload' })
        for (const file of pdfFiles) {
          const formData = new FormData()
          formData.append('file', file)
          formData.append('doc_type', 'pdf')
          const uploadRes = await fetch('/api/kre/upload/file', { method: 'POST', body: formData })
          const uploadData = await uploadRes.json()
          if (uploadRes.status === 503) {
            toast.error('PDF upload not configured (UPLOAD_SERVICE_URL). Add it to .env and restart.', { id: 'file-upload' })
            break
          }
          if (!uploadRes.ok) {
            toast.error((uploadData as { error?: string }).error || 'PDF upload failed', { id: 'file-upload' })
            continue
          }
          const docId = (uploadData as { doc_id?: string }).doc_id
          if (!docId) continue
          toast.loading(`Indexing ${file.name}...`, { id: 'file-upload' })
          const result = await pollKreDocStatus(docId)
          if (result.status === 'completed') {
            toast.success(`"${file.name}" indexed — you can search it in answers`, { id: 'file-upload' })
            if (onIndexed) {
              onIndexed({ name: file.name, type: 'pdf', docId })
            }
          } else if (result.status === 'failed') {
            toast.error(result.error || `Indexing failed for ${file.name}`, { id: 'file-upload' })
          } else if (result.status === 'timeout') {
            toast.success(`"${file.name}" uploaded — indexing may still complete in background`, { id: 'file-upload' })
          } else {
            toast.success(`"${file.name}" uploaded — indexing in background`, { id: 'file-upload' })
          }
        }
      }

      if (imageFiles.length > 0) {
        toast.loading(`Uploading ${imageFiles.length} image(s) for search...`, { id: 'file-upload' })
        for (const file of imageFiles) {
          const formData = new FormData()
          formData.append('file', file)
          formData.append('doc_type', 'image')
          const uploadRes = await fetch('/api/kre/upload/file', { method: 'POST', body: formData })
          const uploadData = await uploadRes.json()
          if (uploadRes.status === 503) {
            toast.error('Image upload not configured (UPLOAD_SERVICE_URL)', { id: 'file-upload' })
            break
          }
          if (!uploadRes.ok) {
            toast.error((uploadData as { error?: string }).error || 'Image upload failed', { id: 'file-upload' })
            continue
          }
          const docId = (uploadData as { doc_id?: string }).doc_id
          if (!docId) continue
          toast.loading(`Indexing ${file.name}...`, { id: 'file-upload' })
          const result = await pollKreDocStatus(docId)
          if (result.status === 'completed') {
            toast.success(`"${file.name}" indexed for search`, { id: 'file-upload' })
            if (onIndexed) {
              onIndexed({ name: file.name, type: 'image', docId })
            }
          } else if (result.status === 'failed') {
            toast.error(result.error || `Indexing failed for ${file.name}`, { id: 'file-upload' })
          } else if (result.status === 'timeout') {
            toast.success(`"${file.name}" uploaded — indexing may still complete in background`, { id: 'file-upload' })
          } else {
            toast.success(`"${file.name}" uploaded — indexing in background`, { id: 'file-upload' })
          }
        }
      }

      if (otherFiles.length > 0) {
        toast.loading('Processing files...', { id: 'file-upload' })
        const formData = new FormData()
        otherFiles.forEach((file) => formData.append('files', file))
        const res = await fetch('/api/upload', { method: 'POST', body: formData })
        const data = await res.json()
        if (!res.ok) {
          throw new Error(data.error || 'Upload failed')
        }
        if (onFilesProcessed) {
          const processed: ProcessedFile[] = data.files.map((f: any) => ({
            name: f.name,
            type: f.type,
            content: f.content,
          }))
          onFilesProcessed(processed)
          toast.success(`${data.files.length} file(s) processed`, { id: 'file-upload' })
        }
      }
    } catch (error: any) {
      console.error('[GeneralConnectorsMenu] Upload error:', error)
      toast.error(error.message || 'Upload failed', { id: 'file-upload' })
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  return (
    <div className="relative" ref={dropdownRef}>
      {audioUploadResult && (
        <AudioUploadResultPanel
          data={audioUploadResult}
          onClose={() => setAudioUploadResult(null)}
        />
      )}
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-label={isInsideInput ? 'Add files and connectors' : 'Open file and connectors menu'}
        className={isInsideInput 
          ? "w-9 h-9 flex items-center justify-center rounded-full bg-[rgba(255,255,255,0.95)] dark:bg-[rgba(31,33,33,0.98)] border border-[rgba(94,82,64,0.16)] dark:border-[rgba(255,255,255,0.18)] shadow-sm hover:shadow-md hover:bg-white dark:hover:bg-[rgba(31,33,33,1)] text-[rgba(98,108,113,0.9)] dark:text-[rgba(255,255,255,0.9)] transition-all duration-150 flex-shrink-0"
          : "inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 transition-colors"
        }
      >
        {isInsideInput ? (
          <span className="text-xl leading-none">+</span>
        ) : (
          <>
            <FiUpload className="w-4 h-4" />
            <span className="hidden sm:inline">Upload files or images</span>
            <span className="sm:hidden">Upload</span>
            <FiChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <>
            {/* Wrapper: hit area extends when submenu is open; visible menu shape never changes */}
            <div
              className={`absolute left-0 z-50 ${positionMenuByViewport && openMenuUp ? 'bottom-full mb-2' : 'top-full mt-2'} ${activePanel ? 'w-[548px]' : ''}`}
              onMouseLeave={() => setActivePanel(null)}
            >
            <motion.div
              initial={{ opacity: 0, y: positionMenuByViewport && openMenuUp ? 10 : -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: positionMenuByViewport && openMenuUp ? 10 : -10 }}
              className="w-[280px] max-w-[90vw] bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl overflow-visible relative"
            >
              <div className="p-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,.pdf,.docx,.doc,.csv,.txt,.mp3,.wav,.webm,.m4a,.ogg,.flac"
                  className="hidden"
                  onChange={handleFileChange}
                />

                {/* Main column: main actions - submenu only for Add files from cloud, Connectors, More */}
                <div className="flex flex-col w-full">
                <button
                  type="button"
                  onClick={handleLocalUploadClick}
                  onMouseEnter={() => setActivePanel(null)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                >
                  <FiUpload className="w-4 h-4 text-gray-600 dark:text-gray-400" />
                  <span>Upload files or images</span>
                  <span className="ml-auto text-xs text-gray-500 dark:text-gray-400">Ctrl+U</span>
                </button>

                <div
                  onMouseEnter={() => setActivePanel('cloud')}
                >
                  <button
                    type="button"
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-colors ${
                      activePanel === 'cloud'
                        ? 'bg-gray-50 dark:bg-gray-800/60 text-gray-900 dark:text-gray-100'
                        : 'text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50'
                    }`}
                  >
                    <FiCloud className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                    <span>Add files from cloud</span>
                    <FiChevronRight className="ml-auto w-4 h-4" />
                  </button>
                </div>

                <div
                  onMouseEnter={() => setActivePanel('connectors')}
                >
                  <button
                    type="button"
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-colors ${
                      activePanel === 'connectors'
                        ? 'bg-gray-50 dark:bg-gray-800/60 text-gray-900 dark:text-gray-100'
                        : 'text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50'
                    }`}
                  >
                    <FiLink2 className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                    <span>Connectors and sources</span>
                    <FiChevronRight className="ml-auto w-4 h-4" />
                  </button>
                </div>

                <div
                  className="border-t border-gray-200 dark:border-gray-800 my-2"
                  onMouseEnter={() => setActivePanel(null)}
                  role="separator"
                  aria-hidden
                />

                {/* Additional Perplexity menu items: Deep research, Model council, then More at bottom */}
                <button
                  type="button"
                  disabled
                  onMouseEnter={() => setActivePanel(null)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm text-gray-500 dark:text-gray-400 cursor-not-allowed"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <span>Deep research</span>
                  <span className="ml-auto text-xs">Coming soon</span>
                </button>
                <button
                  type="button"
                  disabled
                  onMouseEnter={() => setActivePanel(null)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm text-gray-500 dark:text-gray-400 cursor-not-allowed"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                  <span>Model council Max</span>
                  <span className="ml-auto text-xs bg-[#21808d] text-white px-1.5 py-0.5 rounded text-[10px]">Max</span>
                </button>
                <div
                  onMouseEnter={() => setActivePanel('more')}
                >
                  <button
                    type="button"
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-colors ${
                      activePanel === 'more'
                        ? 'bg-gray-50 dark:bg-gray-800/60 text-gray-900 dark:text-gray-100'
                        : 'text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50'
                    }`}
                  >
                    <svg className="w-4 h-4 text-gray-500 dark:text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
                    </svg>
                    <span>More</span>
                    <FiChevronRight className="ml-auto w-4 h-4" />
                  </button>
                </div>
                </div>
              </div>

              {/* Sub-menu: positioned to the right of main menu so it stays visible when menu opens up or down */}
              {activePanel && (
                <motion.div
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  transition={{ duration: 0.15 }}
                  className="absolute left-full top-6 ml-0.5 w-[260px] max-w-[90vw] bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl z-[60] overflow-hidden"
                >
                <div className="p-2">
                  <AnimatePresence mode="wait">
                    {activePanel === 'cloud' && (
                      <motion.div
                        key="cloud-panel"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                        className="space-y-2"
                      >
                      <div className="text-xs font-medium text-gray-500 dark:text-gray-400 px-2">
                        Cloud storage
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                if (connectionStatus.google_drive) {
                                  // Already connected, show file picker
                                  setFilePickerProvider('google_drive')
                                  setShowFilePicker(true)
                                  setIsOpen(false)
                                } else {
                                  // Not connected, initiate OAuth
                                  toast.loading('Connecting to Google Drive...', { id: 'google-drive-auth' })
                                  const res = await fetch('/api/integrations/google-drive/auth')
                                  const data = await res.json()
                                  if (res.ok && data.authUrl) {
                                    window.location.href = data.authUrl
                                  } else {
                                    toast.error(data.message || 'Google Drive integration not configured', { id: 'google-drive-auth' })
                                  }
                                }
                              } catch (error: any) {
                                toast.error('Failed to connect to Google Drive', { id: 'google-drive-auth' })
                              }
                            }}
                            className="flex-1 flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                          >
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M7.71 3.5L1.15 15l3.42 5.91L12 15.77l-1.12-1.95-3.42 5.92L3.27 15l5.56-9.61L7.71 3.5zm9.58 0L12.85 15l1.12 1.95 3.42-5.92L20.73 15l-5.56 9.61L16.29 20.5 22.85 15 7.71 3.5z"/>
                            </svg>
                            <span>Google Drive</span>
                          </button>
                          {connectionStatus.google_drive && (
                            <>
                              <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#21808d]/10 dark:bg-[#21808d]/20">
                                <div className="w-2 h-2 rounded-full bg-[#21808d]"></div>
                                <span className="text-[10px] font-medium text-[#21808d] dark:text-[#21808d]">Connected</span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleDisconnect('google_drive')
                                }}
                                className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 dark:text-red-400 transition-colors"
                                title="Disconnect Google Drive"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </button>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                if (connectionStatus.dropbox) {
                                  // Already connected, show file picker
                                  setFilePickerProvider('dropbox')
                                  setShowFilePicker(true)
                                  setIsOpen(false)
                                } else {
                                  // Not connected, initiate OAuth
                                  toast.loading('Connecting to Dropbox...', { id: 'dropbox-auth' })
                                  const res = await fetch('/api/integrations/dropbox/auth')
                                  const data = await res.json()
                                  if (res.ok && data.authUrl) {
                                    window.location.href = data.authUrl
                                  } else {
                                    toast.error(data.message || 'Dropbox integration not configured', { id: 'dropbox-auth' })
                                  }
                                }
                              } catch (error: any) {
                                toast.error('Failed to connect to Dropbox', { id: 'dropbox-auth' })
                              }
                            }}
                            className="flex-1 flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                          >
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M6 2L2 7l4 5h4V2H6zm8 0v10h4l4-5-4-5h-4zm-6 12v8l6 2v-8l-6-2z"/>
                            </svg>
                            <span>Dropbox</span>
                          </button>
                          {connectionStatus.dropbox && (
                            <>
                              <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#21808d]/10 dark:bg-[#21808d]/20">
                                <div className="w-2 h-2 rounded-full bg-[#21808d]"></div>
                                <span className="text-[10px] font-medium text-[#21808d] dark:text-[#21808d]">Connected</span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleDisconnect('dropbox')
                                }}
                                className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 dark:text-red-400 transition-colors"
                                title="Disconnect Dropbox"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </button>
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled
                          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-500 dark:text-gray-400 cursor-not-allowed"
                        >
                          <svg className="w-4 h-4 text-[#0078d4]" viewBox="0 0 24 24" fill="currentColor"><path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z"/></svg>
                          <span>OneDrive</span>
                          <span className="ml-auto text-xs">Coming soon</span>
                        </button>
                        <button
                          type="button"
                          disabled
                          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-500 dark:text-gray-400 cursor-not-allowed"
                        >
                          <svg className="w-4 h-4 text-[#0078d4]" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L2 7v10l10 5 10-5V7L12 2zm0 2.18l6.9 3.45v6.9L12 17.82l-6.9-3.45v-6.9L12 4.18z"/></svg>
                          <span>SharePoint</span>
                          <span className="ml-auto text-xs">Coming soon</span>
                        </button>
                        <button
                          type="button"
                          disabled
                          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-500 dark:text-gray-400 cursor-not-allowed"
                        >
                          <svg className="w-4 h-4 text-[#0061d5]" viewBox="0 0 24 24" fill="currentColor"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z"/></svg>
                          <span>Box</span>
                          <span className="ml-auto text-xs">Coming soon</span>
                        </button>
                        <button
                          type="button"
                          disabled
                          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-500 dark:text-gray-400 cursor-not-allowed"
                        >
                          <div className="w-4 h-4 rounded bg-gray-300 dark:bg-gray-600" />
                          <span>GitHub</span>
                          <span className="ml-auto text-xs">Coming soon</span>
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {activePanel === 'connectors' && (
                    <motion.div
                      key="connectors-panel"
                      initial={{ opacity: 0, x: 8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -8 }}
                      transition={{ duration: 0.15 }}
                      className="mt-1 space-y-2"
                    >
                      <div className="text-xs font-medium text-gray-500 dark:text-gray-400 px-2">
                        Connectors and sources
                      </div>
                      <div className="space-y-1">
                        <button
                          type="button"
                          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                        >
                          <div className="w-4 h-4 rounded bg-[#21808d] flex items-center justify-center">
                            <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                          </div>
                          <span>Web</span>
                        </button>
                        <button
                          type="button"
                          disabled
                          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-500 dark:text-gray-400 cursor-not-allowed"
                        >
                          <div className="w-4 h-4 rounded bg-gray-300 dark:bg-gray-600" />
                          <span>Gmail with Calendar</span>
                          <FiChevronRight className="ml-auto w-4 h-4" />
                        </button>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                if (connectionStatus.google_drive) {
                                  setFilePickerProvider('google_drive')
                                  setShowFilePicker(true)
                                  setIsOpen(false)
                                } else {
                                  toast.loading('Connecting to Google Drive...', { id: 'google-drive-connector' })
                                  const res = await fetch('/api/integrations/google-drive/auth')
                                  const data = await res.json()
                                  if (res.ok && data.authUrl) {
                                    window.location.href = data.authUrl
                                  } else {
                                    toast.error(data.message || 'Google Drive integration not configured', { id: 'google-drive-connector' })
                                  }
                                }
                              } catch (error: any) {
                                toast.error('Failed to connect to Google Drive', { id: 'google-drive-connector' })
                              }
                            }}
                            className="flex-1 flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                          >
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M7.71 3.5L1.15 15l3.42 5.91L12 15.77l-1.12-1.95-3.42 5.92L3.27 15l5.56-9.61L7.71 3.5zm9.58 0L12.85 15l1.12 1.95 3.42-5.92L20.73 15l-5.56 9.61L16.29 20.5 22.85 15 7.71 3.5z"/>
                            </svg>
                            <span>Google Drive</span>
                          </button>
                          {connectionStatus.google_drive && (
                            <>
                              <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#21808d]/10 dark:bg-[#21808d]/20">
                                <div className="w-2 h-2 rounded-full bg-[#21808d]"></div>
                                <span className="text-[10px] font-medium text-[#21808d] dark:text-[#21808d]">Connected</span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleDisconnect('google_drive')
                                }}
                                className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 dark:text-red-400 transition-colors"
                                title="Disconnect Google Drive"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </button>
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled
                          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-500 dark:text-gray-400 cursor-not-allowed"
                        >
                          <div className="w-4 h-4 rounded bg-gray-300 dark:bg-gray-600" />
                          <span>Social</span>
                        </button>
                        <button
                          type="button"
                          disabled
                          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-500 dark:text-gray-400 cursor-not-allowed"
                        >
                          <div className="w-4 h-4 rounded bg-gray-300 dark:bg-gray-600" />
                          <span>Asana</span>
                          <FiChevronRight className="ml-auto w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled
                          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-500 dark:text-gray-400 cursor-not-allowed"
                        >
                          <div className="w-4 h-4 rounded bg-gray-300 dark:bg-gray-600" />
                          <span>Confluence</span>
                          <FiChevronRight className="ml-auto w-4 h-4" />
                        </button>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                if (connectionStatus.dropbox) {
                                  setFilePickerProvider('dropbox')
                                  setShowFilePicker(true)
                                  setIsOpen(false)
                                } else {
                                  toast.loading('Connecting to Dropbox...', { id: 'dropbox-connector' })
                                  const res = await fetch('/api/integrations/dropbox/auth')
                                  const data = await res.json()
                                  if (res.ok && data.authUrl) {
                                    window.location.href = data.authUrl
                                  } else {
                                    toast.error(data.message || 'Dropbox integration not configured', { id: 'dropbox-connector' })
                                  }
                                }
                              } catch (error: any) {
                                toast.error('Failed to connect to Dropbox', { id: 'dropbox-connector' })
                              }
                            }}
                            className="flex-1 flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                          >
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M6 2L2 7l4 5h4V2H6zm8 0v10h4l4-5-4-5h-4zm-6 12v8l6 2v-8l-6-2z"/>
                            </svg>
                            <span>Dropbox</span>
                            <FiChevronRight className="ml-auto w-4 h-4" />
                          </button>
                          {connectionStatus.dropbox && (
                            <>
                              <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#21808d]/10 dark:bg-[#21808d]/20">
                                <div className="w-2 h-2 rounded-full bg-[#21808d]"></div>
                                <span className="text-[10px] font-medium text-[#21808d] dark:text-[#21808d]">Connected</span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleDisconnect('dropbox')
                                }}
                                className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 dark:text-red-400 transition-colors"
                                title="Disconnect Dropbox"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </button>
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setIsOpen(false)
                            setActivePanel(null)
                            router.push('/settings/connectors')
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                        >
                          <FiLink2 className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                          <span>Manage Connectors</span>
                          <svg className="ml-auto w-4 h-4 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                          </svg>
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {activePanel === 'more' && (
                    <motion.div
                      key="more-panel"
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -8 }}
                      transition={{ duration: 0.15 }}
                      className="mt-1 space-y-1"
                    >
                      <div className="text-xs font-medium text-gray-500 dark:text-gray-400 px-2">
                        More
                      </div>
                      <button
                        type="button"
                        disabled
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-500 dark:text-gray-400 cursor-not-allowed"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                        </svg>
                        <span>Create files and apps</span>
                        <span className="ml-auto text-xs">Coming soon</span>
                      </button>
                      <button
                        type="button"
                        disabled
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm text-gray-500 dark:text-gray-400 cursor-not-allowed"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                        </svg>
                        <span>Learn step by step</span>
                        <span className="ml-auto text-xs">Coming soon</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
            )}
            </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>

      {/* Cloud File Picker Modal */}
      {filePickerProvider && (
        <CloudFilePicker
          isOpen={showFilePicker}
          onClose={() => {
            setShowFilePicker(false)
            setFilePickerProvider(null)
          }}
          provider={filePickerProvider}
          onFilesSelected={(files) => {
            if (onFilesProcessed) {
              onFilesProcessed(files)
            }
            setShowFilePicker(false)
            setFilePickerProvider(null)
          }}
        />
      )}
    </div>
  )
}

