'use client'

/**
 * AnswerFeedbackBar (Phase 2 production)
 * "Was this accurate?" thumbs + optional comment, wired to POST /api/kre/feedback.
 * Visible below each KRE answer; production-grade, accessible.
 */

import React, { useState } from 'react'

export interface AnswerFeedbackBarProps {
  answerId: string
  query?: string
  /** Optional: hide comment box to keep UI minimal (still send response_accurate). */
  showComment?: boolean
  className?: string
}

type FeedbackState = 'idle' | 'submitting' | 'submitted' | 'error'

export default function AnswerFeedbackBar({
  answerId,
  query,
  showComment = true,
  className = '',
}: AnswerFeedbackBarProps) {
  const [accurate, setAccurate] = useState<boolean | null>(null)
  const [comment, setComment] = useState('')
  const [state, setState] = useState<FeedbackState>('idle')

  const handleSubmit = async (response_accurate: boolean) => {
    if (state !== 'idle' && state !== 'error') return
    setAccurate(response_accurate)
    setState('submitting')

    try {
      const res = await fetch('/api/kre/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answerId,
          response_accurate,
          comment: comment.trim() || undefined,
          query: query?.trim() || undefined,
        }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data?.error || `Request failed: ${res.status}`)
      }

      setState('submitted')
    } catch (e: any) {
      setState('error')
      console.error('[AnswerFeedbackBar]', e?.message || e)
    }
  }

  if (state === 'submitted') {
    return (
      <div
        className={`flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 ${className}`}
        role="status"
        aria-live="polite"
      >
        <span>Thanks for your feedback.</span>
      </div>
    )
  }

  return (
    <div
      className={`flex flex-col gap-3 pt-4 mt-4 border-t border-gray-200/60 dark:border-gray-700/60 ${className}`}
      role="region"
      aria-label="Rate this answer"
    >
      <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
        Was this accurate?
      </p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => handleSubmit(true)}
          disabled={state === 'submitting'}
          aria-pressed={accurate === true}
          className={`
            inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium
            transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-[#21808d]
            disabled:opacity-60 disabled:cursor-not-allowed
            ${accurate === true
              ? 'bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-200'
              : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
            }
          `}
        >
          <span aria-hidden="true">👍</span>
          <span>Yes</span>
        </button>
        <button
          type="button"
          onClick={() => handleSubmit(false)}
          disabled={state === 'submitting'}
          aria-pressed={accurate === false}
          className={`
            inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium
            transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-[#21808d]
            disabled:opacity-60 disabled:cursor-not-allowed
            ${accurate === false
              ? 'bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200'
              : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
            }
          `}
        >
          <span aria-hidden="true">👎</span>
          <span>No</span>
        </button>
        {state === 'submitting' && (
          <span className="text-sm text-gray-500 dark:text-gray-400">Sending…</span>
        )}
        {state === 'error' && (
          <span className="text-sm text-red-600 dark:text-red-400">
            Failed to send. Try again.
          </span>
        )}
      </div>

      {showComment && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`feedback-comment-${answerId}`} className="text-xs text-gray-500 dark:text-gray-400">
            Optional comment (max 2000 chars)
          </label>
          <textarea
            id={`feedback-comment-${answerId}`}
            value={comment}
            onChange={(e) => setComment(e.target.value.slice(0, 2000))}
            placeholder="What could be better?"
            rows={2}
            maxLength={2000}
            disabled={state === 'submitting' || state === 'submitted'}
            className="w-full max-w-md px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg
              bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100
              focus:outline-none focus:ring-2 focus:ring-[#21808d] focus:border-transparent
              disabled:opacity-60 disabled:cursor-not-allowed"
            aria-describedby={`feedback-comment-hint-${answerId}`}
          />
          <span id={`feedback-comment-hint-${answerId}`} className="text-xs text-gray-400 dark:text-gray-500">
            {comment.length}/2000
          </span>
        </div>
      )}
    </div>
  )
}
