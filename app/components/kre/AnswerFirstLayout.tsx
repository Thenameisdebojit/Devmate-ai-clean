/**
 * Answer-First Layout
 * Big, clean answer at top with no preamble
 */

'use client'

import { motion } from 'framer-motion'

interface AnswerFirstLayoutProps {
  children: React.ReactNode
  className?: string
}

export default function AnswerFirstLayout({ children, className = '' }: AnswerFirstLayoutProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={`w-full ${className}`}
    >
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
        {children}
      </div>
    </motion.div>
  )
}
