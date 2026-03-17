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
  const level = confidence > 0.7 ? 'high' : confidence >= 0.4 ? 'medium' : 'low'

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
          <div className="relative group">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300 cursor-help">
              Confidence
            </span>
            {/* Tooltip */}
            <div className="absolute bottom-full left-0 mb-2 hidden group-hover:block z-50">
              <div className="bg-gray-900 dark:bg-gray-800 text-white text-xs rounded-lg px-3 py-2 shadow-lg max-w-xs">
                <p className="font-semibold mb-1">Confidence Score</p>
                <p className="text-gray-300">
                  This score indicates how well-supported the answer is by reliable sources. 
                  Higher scores mean more trustworthy information.
                </p>
                <div className="absolute bottom-0 left-4 transform translate-y-full w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-gray-900 dark:border-t-gray-800"></div>
              </div>
            </div>
          </div>
          <ConfidenceIndicator confidence={confidence} size="sm" />
        </div>

        {showDetails && (
          <button
            onClick={() => setShowExplanation(!showExplanation)}
            className="text-xs text-[#21808d] dark:text-[#21808d] hover:text-[#1a6b77] dark:hover:text-[#1a6b77] transition-colors"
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
