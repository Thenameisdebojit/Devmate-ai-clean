'use client'

import { motion } from 'framer-motion'
import { FiEdit2 } from 'react-icons/fi'
import CopyButton from '../CopyButton'
import KREAnswerDisplay from './KREAnswerDisplay'

interface ConversationMessage {
  role: 'user' | 'assistant'
  query?: string
  answer?: string
  response?: any
  timestamp: string
}

interface ConversationThreadProps {
  messages: ConversationMessage[]
  onCitationClick?: (index: number) => void
  onEditUserMessage?: (index: number, text: string) => void
}

export default function ConversationThread({ messages, onCitationClick, onEditUserMessage }: ConversationThreadProps) {
  if (!messages || messages.length === 0) return null

  return (
    <div className="max-w-[896px] mx-auto px-4 sm:px-6 md:px-8 py-6 space-y-6">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Conversation History</h2>
      </div>
      
      <div className="space-y-6">
        {messages.map((message, index) => (
          <motion.div
            key={index}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
            className="space-y-4"
          >
            {/* User Message - no avatar; copy + edit icons */}
            {message.role === 'user' && message.query && (
              <div className="group flex items-start gap-2">
                <div className="flex-shrink-0 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <CopyButton text={message.query} />
                  {onEditUserMessage ? (
                    <button
                      type="button"
                      onClick={() => onEditUserMessage(index, message.query!)}
                      className="flex items-center justify-center w-8 h-8 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
                      title="Edit"
                      aria-label="Edit message"
                    >
                      <FiEdit2 className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="flex items-center justify-center w-8 h-8 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                      title="Edit (coming soon)"
                      aria-label="Edit message"
                    >
                      <FiEdit2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-base text-gray-900 dark:text-white leading-relaxed">
                    {message.query}
                  </p>
                </div>
              </div>
            )}

            {/* Assistant Message - no avatar, no "Devmate" label; copy icon only */}
            {message.role === 'assistant' && (message.answer || message.response) && (
              <div className="group flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  {message.response?.answer ? (
                    <div className="relative">
                      <div className="absolute top-0 right-0 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                        <CopyButton
                          text={
                            typeof message.response.answer === 'object' && message.response.answer?.answer
                              ? message.response.answer.answer
                              : typeof message.response.answer === 'string'
                                ? message.response.answer
                                : message.answer || ''
                          }
                        />
                      </div>
                      <KREAnswerDisplay
                        answer={message.response.answer}
                        query={message.query || ''}
                        answerId={message.response.answerId}
                        onCitationClick={onCitationClick}
                      />
                    </div>
                  ) : message.answer ? (
                    <div className="relative prose prose-lg dark:prose-invert max-w-none">
                      <div className="absolute top-0 right-0 opacity-0 group-hover:opacity-100 transition-opacity">
                        <CopyButton text={message.answer} />
                      </div>
                      <p className="text-base text-gray-900 dark:text-white leading-relaxed">
                        {message.answer}
                      </p>
                    </div>
                  ) : null}
                </div>
              </div>
            )}
          </motion.div>
        ))}
      </div>
    </div>
  )
}
