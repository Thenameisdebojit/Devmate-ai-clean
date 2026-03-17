'use client'

import React, { useState, useRef, useEffect } from 'react'
import { useChatStore, AIModelSelection } from '../store/useChatStore'
import toast from 'react-hot-toast'
import { FiSend, FiStopCircle, FiPaperclip, FiX, FiImage, FiChevronDown, FiZap, FiCpu } from 'react-icons/fi'
import { SiOpenai, SiGoogle } from 'react-icons/si'
import { motion, AnimatePresence } from 'framer-motion'
import GeneralConnectorsMenu from './kre/GeneralConnectorsMenu'
import AttachmentChips from './kre/AttachmentChips'

interface InputSectionProps {
  onNewChat: () => void
  /** When true (default), connector menu and model dropdown open up/down by viewport. Set false for General domain. */
  positionMenuByViewport?: boolean
  /** When false, hide the "Devmate can make mistakes" line (e.g. sticky bottom bar so only chatbox shows). */
  showDisclaimer?: boolean
  /** When true, input card has no solid background so content behind (e.g. code) stays visible. */
  transparentCard?: boolean
  /** Controls horizontal width based on placement: center hero vs bottom overlay. Defaults to 'center'. */
  inputPosition?: 'center' | 'bottom'
}

interface UploadedFile {
  file: File
  preview: string
  type: string
  name?: string
  content?: string
}

export default function InputSection({
  onNewChat,
  positionMenuByViewport = true,
  showDisclaimer = true,
  transparentCard = false,
  inputPosition = 'center',
}: InputSectionProps) {
  const [prompt, setPrompt] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([])
  const [showModelSelector, setShowModelSelector] = useState(false)
  const [modelDropdownOpenUp, setModelDropdownOpenUp] = useState(false)
  const [pendingModel, setPendingModel] = useState<AIModelSelection | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const { addMessage, updateLastMessage, currentDomain, messages, selectedModel, setSelectedModel, getThinkingForModel, setThinkingForModel, getThinkingEnabled } = useChatStore()
  const isAppGenerator = currentDomain === 'app-generator'
  const effectiveSelection = pendingModel ?? selectedModel
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px'
    }
  }, [prompt])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowModelSelector(false)
        setPendingModel(null)
      }
    }

    if (showModelSelector) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showModelSelector])

  const getModelLabel = (model: AIModelSelection) => {
    switch (model) {
      case 'auto':
        return 'Auto (Smart)'
      case 'gpt-5.2':
        return 'GPT-5.2'
      case 'gemini-3-pro':
        return 'Gemini 3 Pro'
      case 'gemini-2.5-flash':
        return 'Gemini 2.5 Flash'
      case 'grok-4.1':
        return 'Grok 4.1'
      case 'kimi-k2':
        return 'Kimi K2'
      case 'deepseek-3':
        return 'DeepSeek 3'
      case 'meta-llama':
        return 'Meta Llama'
      default:
        return 'Auto (Smart)'
    }
  }

  const getModelIcon = (model: AIModelSelection) => {
    switch (model) {
      case 'auto':
        return <FiZap className="w-3 h-3" />
      case 'gpt-5.2':
        return <SiOpenai className="w-3 h-3 text-green-600" />
      case 'gemini-3-pro':
        return <SiGoogle className="w-3 h-3 text-purple-600" />
      case 'gemini-2.5-flash':
        return <FiCpu className="w-3 h-3 text-blue-500" />
      case 'grok-4.1':
        return <FiCpu className="w-3 h-3 text-rose-500" />
      case 'kimi-k2':
        return <FiCpu className="w-3 h-3 text-orange-500" />
      case 'deepseek-3':
        return <FiCpu className="w-3 h-3 text-cyan-500" />
      case 'meta-llama':
        return <FiCpu className="w-3 h-3 text-indigo-500" />
      default:
        return <FiZap className="w-3 h-3" />
    }
  }

  const handleModelSelect = (model: AIModelSelection) => {
    if (model === 'auto') {
      setSelectedModel('auto')
      setPendingModel(null)
      setShowModelSelector(false)
      toast.success('Switched to Auto (Smart)')
      return
    }
    if (pendingModel === model) {
      setSelectedModel(model)
      setThinkingForModel(model, false)
      setPendingModel(null)
      setShowModelSelector(false)
      toast.success(`Switched to ${getModelLabel(model)}`)
      return
    }
    setPendingModel(model)
  }

  const handleConfirmThinking = () => {
    if (pendingModel && pendingModel !== 'auto') {
      setSelectedModel(pendingModel)
      setThinkingForModel(pendingModel, true)
      setPendingModel(null)
      setShowModelSelector(false)
      toast.success(`Switched to ${getModelLabel(pendingModel)} Thinking`)
    }
  }

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files) return

    // For General domain, handle images directly for RAG
    if (currentDomain === 'general') {
      const imageFiles = Array.from(files).filter(f => f.type.startsWith('image/'))
      if (imageFiles.length > 0) {
        for (const file of imageFiles) {
          const reader = new FileReader()
          reader.onload = (event) => {
            const base64 = event.target?.result as string
            setUploadedFiles(prev => [...prev, {
              file,
              preview: base64,
              type: 'image',
              name: file.name,
              content: base64 // Full base64 data URL for RAG
            }])
          }
          reader.readAsDataURL(file)
        }
        toast.success(`${imageFiles.length} image(s) ready for query`, { id: 'file-upload' })
        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }
        return
      }
    }

    // For other domains or non-image files, use existing upload API
    const formData = new FormData()
    Array.from(files).forEach(file => {
      formData.append('files', file)
    })

    try {
      toast.loading('Processing files...', { id: 'file-upload' })
      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData
      })

      if (!response.ok) {
        throw new Error('Failed to process files')
      }

      const data = await response.json()
      
      data.files.forEach((processedFile: any, index: number) => {
        const originalFile = Array.from(files)[index]
        setUploadedFiles(prev => [...prev, {
          file: originalFile,
          preview: processedFile.type === 'image' ? processedFile.content : '',
          type: processedFile.type,
          name: processedFile.name,
          content: processedFile.content
        }])
      })

      toast.success(`${data.count} file(s) processed`, { id: 'file-upload' })
    } catch (error) {
      toast.error('Failed to process files', { id: 'file-upload' })
    }
    
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const removeFile = (index: number) => {
    setUploadedFiles(prev => prev.filter((_, i) => i !== index))
  }

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault()

    if ((!prompt.trim() && uploadedFiles.length === 0) || isLoading) {
      return
    }

    const userPrompt = prompt.trim()
    setPrompt('')
    setIsLoading(true)

    let messageContent = userPrompt

    if (uploadedFiles.length > 0) {
      messageContent = `${userPrompt}\n\n[Attached ${uploadedFiles.length} image${uploadedFiles.length > 1 ? 's' : ''}]`
    }

    addMessage({
      type: 'user',
      content: messageContent,
    })

    addMessage({
      type: 'assistant',
      content: '',
    })

    try {
      const filesData = uploadedFiles.map(f => ({
        name: f.name || f.file.name,
        type: f.type,
        content: f.content || ''
      }))

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          action: 'generate',
          prompt: userPrompt,
          domain: currentDomain,
          chatHistory: messages,
          files: filesData,
          selectedAgent: selectedModel,
          thinkingEnabled: getThinkingEnabled(),
        })
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to get response')
      }

      const reader = response.body?.getReader()
      const decoder = new TextDecoder()
      let accumulatedText = ''
      let buffer = ''
      let currentModelUsed = ''
      let lastChunkTime = Date.now()
      // Longer timeout for code generation - code generation can take longer, especially with optimized prompts
      const TIMEOUT_MS = 120000 // 2 minutes for code generation (increased from 60s to handle longer generation times)

      if (reader) {
        const readWithTimeout = async () => {
          while (true) {
            let timeoutId: NodeJS.Timeout | null = null
            
            const timeoutPromise = new Promise((_, reject) => {
              timeoutId = setTimeout(() => reject(new Error(`Stream timeout - no data received for ${TIMEOUT_MS / 1000} seconds`)), TIMEOUT_MS)
            })
            
            const readPromise = reader.read()
            
            try {
              const { done, value } = await Promise.race([readPromise, timeoutPromise]) as ReadableStreamReadResult<Uint8Array>
              
              if (timeoutId) clearTimeout(timeoutId)
              
              if (done) break
              lastChunkTime = Date.now()

              const chunk = decoder.decode(value, { stream: true })
              buffer += chunk
              
              const lines = buffer.split('\n')
              buffer = lines.pop() || ''

              for (const line of lines) {
                if (line.startsWith('data: ')) {
                  const data = line.slice(6).trim()
                  if (data === '[DONE]') break

                  try {
                    const parsed = JSON.parse(data)
                    
                    // Handle error messages from the stream
                    if (parsed.error || parsed.type === 'error') {
                      const errorMsg = parsed.error || parsed.message || 'An error occurred while processing your request'
                      throw new Error(errorMsg)
                    }
                    
                    if (parsed.modelUsed) {
                      currentModelUsed = parsed.modelUsed
                      console.log(`[AI Model] Using: ${parsed.modelUsed}`)
                      updateLastMessage(accumulatedText, currentModelUsed)
                    }
                    
                    if (parsed.text) {
                      accumulatedText += parsed.text
                      updateLastMessage(accumulatedText, currentModelUsed)
                    }
                  } catch (e) {
                    if (e instanceof Error && e.message) {
                      throw e
                    }
                    console.warn('Failed to parse SSE chunk:', data)
                  }
                }
              }
            } catch (error) {
              if (timeoutId) clearTimeout(timeoutId)
              throw error
            }
          }
        }
        
        await readWithTimeout()
      }
    } catch (err: any) {
      console.error('Chat error:', err)
      const errorMessage = err.message || 'Failed to process request. Please try again or check your API keys.'
      toast.error(errorMessage)
      
      // Update the last assistant message with error instead of removing it
      const { messages } = useChatStore.getState()
      if (messages.length > 0 && messages[messages.length - 1].type === 'assistant') {
        const updatedMessages = [...messages]
        updatedMessages[updatedMessages.length - 1] = {
          ...updatedMessages[updatedMessages.length - 1],
          content: `❌ **Error**: ${errorMessage}\n\nPlease try:\n1. Checking your API keys are configured\n2. Trying a different AI model\n3. Waiting a moment and retrying`,
          modelUsed: updatedMessages[updatedMessages.length - 1].modelUsed || 'error'
        }
        useChatStore.setState({ messages: updatedMessages })
      } else if (messages.length >= 2) {
        // If no assistant message exists, remove both user and any placeholder assistant
        useChatStore.setState({ 
          messages: messages.slice(0, -2) 
        })
      }
    } finally {
      setIsLoading(false)
      setUploadedFiles([])
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  const handleStop = () => {
    setIsLoading(false)
  }

  const handleIndexed = (info: { name: string; type: string }) => {
    setUploadedFiles((prev) => {
      const deduped = prev.filter((f) => (f.name || f.file.name) !== info.name || f.type !== info.type)
      const placeholderFile = new File([], info.name)
      return [
        {
          file: placeholderFile,
          preview: '',
          type: info.type,
          name: info.name,
          content: '',
        },
        ...deduped,
      ]
    })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="relative w-full mx-auto"
    >
      {/* Input Area - Perplexity style for all domains except App Generator (no layoutId for vertical-only transition).
          Inner boundary is divided horizontally: top text area, bottom controls row (icons). */}
      {!isAppGenerator ? (
        <div className={`relative flex flex-col w-full focus-within:ring-0 focus-within:outline-none ${transparentCard ? 'px-4 py-2 rounded-2xl bg-white dark:bg-[#1F2121]/98 border border-gray-200 dark:border-gray-600 shadow-lg' : 'px-6 py-3 bg-white dark:bg-[#1F2121] rounded-2xl shadow-sm border-t border-gray-200/70 dark:border-gray-700/70'}`}>
          {/* File attachment chips inside the input card, Perplexity-style */}
          <AttachmentChips
            files={uploadedFiles.map((f) => ({
              name: f.name || f.file.name,
              type: f.type,
              size: f.file.size,
              preview: f.preview,
            }))}
            onRemove={(index) => removeFile(index)}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.pdf,.docx,.doc,.csv,.txt"
            multiple
            onChange={handleFileSelect}
            className="hidden"
          />

          {/* Top section: textarea taking full width, slightly taller for better feel */}
          <textarea
            ref={textareaRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={uploadedFiles.length > 0 ? "What would you like to know about this file?" : "Ask anything. Type @ for sources and / for shortcuts."}
            disabled={isLoading}
            aria-label="Message input"
            aria-describedby="input-hint"
            rows={2}
            className="w-full px-2 py-2 text-sm bg-transparent border-0 focus:outline-none focus:ring-0 focus:shadow-none focus-visible:ring-0 focus-visible:shadow-none disabled:opacity-50 disabled:cursor-not-allowed resize-none min-h-[60px] max-h-[200px] overflow-y-auto text-gray-900 dark:text-white placeholder:text-[rgba(98,108,113,0.6)] leading-[1.5]"
            style={{ height: 'auto' }}
            onInput={(e) => {
              const target = e.target as HTMLTextAreaElement
              target.style.height = 'auto'
              target.style.height = `${Math.min(target.scrollHeight, 180)}px`
            }}
          />

          {/* Bottom row: + button on the left, voice/model/send on the right */}
          <div className="mt-2 flex items-center justify-between gap-3">
            <div className="flex-shrink-0">
              <GeneralConnectorsMenu 
                onFilesProcessed={(files) => {
                  // Convert ProcessedFile[] to UploadedFile[]
                  const newFiles: UploadedFile[] = files.map(f => ({
                    file: new File([], f.name),
                    preview: f.type.startsWith('image/') ? f.content : '',
                    type: f.type,
                    name: f.name,
                    content: f.content
                  }))
                  setUploadedFiles(prev => [...prev, ...newFiles])
                }}
                isInsideInput={true}
                positionMenuByViewport={positionMenuByViewport}
                onIndexed={(info) => handleIndexed({ name: info.name, type: info.type })}
              />
            </div>

            <div className="flex items-center gap-2">
              {/* Model selector (left of mic, Perplexity-style) */}
              <div className="relative flex-shrink-0" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => {
                    if (positionMenuByViewport && dropdownRef.current) {
                      const rect = dropdownRef.current.getBoundingClientRect()
                      const midY = (rect.top + rect.bottom) / 2
                      setModelDropdownOpenUp(midY > window.innerHeight * 0.6)
                    } else {
                      setModelDropdownOpenUp(false)
                    }
                    setShowModelSelector(!showModelSelector)
                  }}
                  className="px-3 py-2 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-300 bg-transparent hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors flex items-center gap-2 border border-transparent hover:border-gray-300 dark:hover:border-gray-600"
                  title="Select AI Model"
                >
                  {getModelIcon(selectedModel)}
                  <span className="hidden sm:inline">
                    {selectedModel !== 'auto' && getThinkingForModel(selectedModel)
                      ? `${getModelLabel(selectedModel)} Thinking`
                      : getModelLabel(selectedModel)}
                  </span>
                  <FiChevronDown className="w-3.5 h-3.5 opacity-70" />
                </button>

                <AnimatePresence>
                  {showModelSelector && (
                    <motion.div
                      initial={{ opacity: 0, y: modelDropdownOpenUp ? 10 : -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: modelDropdownOpenUp ? 10 : -10 }}
                      className={`absolute left-0 w-44 bg-white dark:bg-[#2A2C2C] rounded-lg shadow-lg border border-gray-200/50 dark:border-gray-700/50 overflow-hidden z-50 ${modelDropdownOpenUp ? 'bottom-full mb-2' : 'top-full mt-2'}`}
                    >
                      <div className="py-1">
                        {(['auto', 'gpt-5.2', 'gemini-3-pro', 'gemini-2.5-flash', 'grok-4.1', 'kimi-k2', 'deepseek-3', 'meta-llama'] as AIModelSelection[]).map((model) => (
                          <React.Fragment key={model}>
                            <button
                              type="button"
                              onClick={() => handleModelSelect(model)}
                              className={`w-full text-left px-2 py-1 rounded-md text-xs transition-all flex items-center gap-1.5 ${
                                effectiveSelection === model
                                  ? 'bg-[#21808d]/10 dark:bg-[#21808d]/20 text-[#21808d] dark:text-[#21808d] font-medium'
                                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                              }`}
                            >
                              <span className={effectiveSelection === model ? 'text-[#21808d] dark:text-[#21808d]' : 'text-gray-500 dark:text-gray-400'}>
                                {getModelIcon(model)}
                              </span>
                              <div className="flex-1">
                                <div className="font-medium truncate">{getModelLabel(model)}</div>
                              </div>
                              {effectiveSelection === model && !pendingModel && (
                                <svg className="w-3 h-3 text-[#21808d] dark:text-[#21808d] flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" />
                                </svg>
                              )}
                              {effectiveSelection === model && pendingModel && (
                                <span className="text-[10px] text-gray-500 dark:text-gray-400 flex-shrink-0">Tap again for normal</span>
                              )}
                            </button>
                            {effectiveSelection === model && model !== 'auto' && (
                              <div className="px-2 py-1.5 border-b border-gray-200/60 dark:border-gray-700/60">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs text-gray-600 dark:text-gray-400">Thinking</span>
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={getThinkingForModel(effectiveSelection)}
                                    onClick={() => {
                                      const next = !getThinkingForModel(effectiveSelection)
                                      setThinkingForModel(effectiveSelection, next)
                                      if (next && pendingModel) handleConfirmThinking()
                                    }}
                                    className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#21808d]/30 ${
                                      getThinkingForModel(effectiveSelection) ? 'bg-[#21808d]' : 'bg-gray-200 dark:bg-gray-600'
                                    }`}
                                  >
                                    <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition ${getThinkingForModel(effectiveSelection) ? 'translate-x-4' : 'translate-x-0.5'}`} />
                                  </button>
                                </div>
                                {pendingModel && (
                                  <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1">Turn on for thinking version, or tap model again for normal.</p>
                                )}
                              </div>
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Dictation mic (left of send/voice) */}
              <button
                type="button"
                className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-lg bg-transparent hover:bg-[rgba(94,82,64,0.08)] dark:hover:bg-[rgba(255,255,255,0.08)] text-[rgba(98,108,113,0.6)] dark:text-[rgba(255,255,255,0.6)] hover:text-gray-900 dark:hover:text-gray-200 transition-all duration-150"
                aria-label="Start voice input (Ctrl+Shift+V)"
                title="Start voice input (Ctrl+Shift+V)"
              >
                <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                </svg>
              </button>

              {/* When empty: teal voice mode button (Perplexity-style); when typed: send button */}
              {(!prompt.trim() && uploadedFiles.length === 0) ? (
                <button
                  type="button"
                  className="w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center rounded-[10px] bg-[#21808d] text-white hover:bg-[#1D747F] hover:-translate-y-[1px] shadow-[0_2px_8px_rgba(33,128,141,0.2)] hover:shadow-[0_4px_12px_rgba(33,128,141,0.3)] transition-all duration-200 flex-shrink-0"
                  aria-label="Voice mode"
                  title="Voice mode"
                >
                  {/* Perplexity-style voice mode: 3 vertical bars (sound wave) */}
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                    <rect x="4" y="8" width="3" height="8" rx="1.5" />
                    <rect x="10.5" y="4" width="3" height="16" rx="1.5" />
                    <rect x="17" y="10" width="3" height="4" rx="1.5" />
                  </svg>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center text-white bg-[#21808d] rounded-[10px] hover:bg-[#1D747F] hover:-translate-y-[1px] hover:shadow-[0_4px_12px_rgba(33,128,141,0.3)] shadow-[0_2px_8px_rgba(33,128,141,0.2)] transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
                  aria-label="Send message (Enter)"
                  title="Send message (Enter)"
                >
                  {isLoading ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v14m0-14l-4 4m4-4 4 4" />
                    </svg>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        // App Generator - Keep original layout
        <motion.div 
          className="flex items-end gap-2 bg-white dark:bg-[#2A2C2C] rounded-2xl border border-gray-300/50 dark:border-gray-700/50 shadow-sm focus-within:ring-2 focus-within:ring-indigo-600 focus-within:border-transparent transition-all"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.pdf,.docx,.doc,.csv,.txt"
            multiple
            onChange={handleFileSelect}
            className="hidden"
          />
          
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="m-2 p-2 rounded-lg transition-colors text-gray-500 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-700"
            title="Attach image"
          >
            <FiPaperclip className="w-5 h-5" />
          </button>

          <div className="relative flex-shrink-0" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => {
                if (positionMenuByViewport && dropdownRef.current) {
                  const rect = dropdownRef.current.getBoundingClientRect()
                  const midY = (rect.top + rect.bottom) / 2
                  setModelDropdownOpenUp(midY > window.innerHeight * 0.6)
                } else {
                  setModelDropdownOpenUp(false)
                }
                setShowModelSelector(!showModelSelector)
              }}
              className="m-2 px-3 py-2 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors flex items-center gap-2 border border-transparent hover:border-gray-300 dark:hover:border-gray-600"
              title="Select AI Model"
            >
              {getModelIcon(selectedModel)}
              <span className="hidden sm:inline">
                {selectedModel !== 'auto' && getThinkingForModel(selectedModel)
                  ? `${getModelLabel(selectedModel)} Thinking`
                  : getModelLabel(selectedModel)}
              </span>
              <FiChevronDown className="w-3.5 h-3.5 opacity-70" />
            </button>

            <AnimatePresence>
              {showModelSelector && (
                <motion.div
                  initial={{ opacity: 0, y: modelDropdownOpenUp ? 10 : -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: modelDropdownOpenUp ? 10 : -10 }}
                  className={`absolute left-0 w-56 bg-white dark:bg-gray-800 rounded-xl shadow-2xl border border-gray-200/50 dark:border-gray-700/50 overflow-hidden z-50 ${modelDropdownOpenUp ? 'bottom-full mb-2' : 'top-full mt-2'}`}
                >
                  <div className="p-2">
                    {(['auto', 'gpt-5.2', 'gemini-3-pro', 'gemini-2.5-flash', 'grok-4.1', 'kimi-k2', 'deepseek-3', 'meta-llama'] as AIModelSelection[]).map((model) => (
                      <button
                        key={model}
                        type="button"
                        onClick={() => handleModelSelect(model)}
                        className={`w-full text-left px-3 py-2.5 rounded-lg text-sm transition-all flex items-center gap-3 ${
                          selectedModel === model
                            ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 font-medium shadow-sm'
                            : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                        }`}
                      >
                        <span className={selectedModel === model ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-500 dark:text-gray-400'}>
                          {getModelIcon(model)}
                        </span>
                        <div className="flex-1">
                          <div className="font-medium">{getModelLabel(model)}</div>
                          {model === 'auto' && (
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Best model for the task</div>
                          )}
                          {model === 'gpt-5.2' && (
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Latest OpenAI - Advanced reasoning</div>
                          )}
                          {model === 'gemini-3-pro' && (
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Latest Google AI Pro</div>
                          )}
                          {model === 'gemini-2.5-flash' && (
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Fast & efficient</div>
                          )}
                          {model === 'grok-4.1' && (
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Latest xAI - Most intelligent</div>
                          )}
                          {model === 'kimi-k2' && (
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Moonshot AI - Kimi K2</div>
                          )}
                          {model === 'deepseek-3' && (
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">DeepSeek 3 - Advanced</div>
                          )}
                        </div>
                        {selectedModel === model && (
                          <div className="w-2 h-2 rounded-full bg-indigo-600 dark:bg-indigo-400"></div>
                        )}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <textarea
            ref={textareaRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Message Devmate..."
            className="flex-1 bg-transparent px-2 py-3 text-gray-900 dark:text-white placeholder-gray-400 resize-none focus:outline-none max-h-48 min-h-[52px] text-base sm:text-lg"
            rows={1}
            disabled={isLoading}
          />
          
          <button
            type="submit"
            disabled={(!prompt.trim() && uploadedFiles.length === 0) || isLoading}
            className="m-2 p-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
          >
            {isLoading ? (
              <FiStopCircle className="w-5 h-5" onClick={handleStop} />
            ) : (
              <FiSend className="w-5 h-5" />
            )}
          </button>
        </motion.div>
      )}
      {!isAppGenerator && showDisclaimer && (
        <p className="text-xs text-gray-500 dark:text-gray-400 text-center mt-2">
          Devmate can make mistakes. Check important info.
        </p>
      )}
    </form>
  )
}
