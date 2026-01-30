/**
 * Confidence Bar
 * Visual confidence score with color coding and explanations
 */

'use client'

import { useState } from 'react'
import ConfidenceIndicator from './ConfidenceIndicator'

interface ConfidenceBarProps {
  confidence: number
  showDetails?: boolean
}

export default function ConfidenceBar({ confidence, showDetails = true }: ConfidenceBarProps) {
  const [showExplanation, setShowExplanation] = useState(false)
  const percentage = Math.round(confidence * 100)
  const level = confidence >= 0.8 ? 'high' : confidence >= 0.6 ? 'medium' : 'low'

  const colorClasses = {
    high: 'bg-green-500',
    medium: 'bg-yellow-500',
    low: 'bg-red-500',
  }

  const explanations = {
    high: 'High confidence: Answer is well-supported by reliable sources.',
    medium:
      'Medium confidence: Answer is supported but may have some uncertainty. Verify important claims.',
    low: 'Low confidence: Answer has limited support. Please verify before relying on this information.',
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Confidence
          </span>
          <ConfidenceIndicator confidence={confidence} size="sm" />
        </div>

        {showDetails && (
          <button
            onClick={() => setShowExplanation(!showExplanation)}
            className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
          >
            {showExplanation ? 'Hide' : 'Explain'}
          </button>
        )}
      </div>

      {/* Progress Bar */}
      <div className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-500 ${colorClasses[level]}`}
          style={{ width: `${percentage}%` }}
        />
      </div>

      {/* Explanation */}
      {showDetails && showExplanation && (
        <div
          className={`text-xs p-3 rounded-lg ${
            level === 'high'
              ? 'bg-green-50 dark:bg-green-900/20 text-green-800 dark:text-green-300'
              : level === 'medium'
              ? 'bg-yellow-50 dark:bg-yellow-900/20 text-yellow-800 dark:text-yellow-300'
              : 'bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-300'
          }`}
        >
          {explanations[level]}
        </div>
      )}

      {/* Warning for Low Confidence */}
      {level === 'low' && (
        <div className="flex items-start gap-2 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
          <svg
            className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
          <div className="text-sm text-red-800 dark:text-red-300">
            <p className="font-medium mb-1">Low Confidence Warning</p>
            <p className="text-xs">
              This answer has limited source support. Please verify important information before
              relying on it.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
