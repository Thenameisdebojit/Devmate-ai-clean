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
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={`w-full max-w-[896px] mx-auto px-8 ${className}`}
    >
      <div className="text-gray-900 dark:text-gray-100">
        {children}
      </div>
    </motion.div>
  )
}
