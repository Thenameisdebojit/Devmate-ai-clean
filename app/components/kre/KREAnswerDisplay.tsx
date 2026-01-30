/**
 * KRE Answer Display
 * Main answer display component with markdown rendering
 */

'use client'

import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { vscDarkPlus } from 'react-syntax-highlighter/dist/cjs/styles/prism'
import AnswerFirstLayout from './AnswerFirstLayout'
import InlineCitations from './InlineCitations'
import { GroundedAnswer } from '@/lib/kre/generation/types'

interface KREAnswerDisplayProps {
  answer: GroundedAnswer
  query?: string
}

export default function KREAnswerDisplay({ answer, query }: KREAnswerDisplayProps) {
  // Check if fallback was used
  const usedFallback = answer.metadata?.fallbackUsed === true
  const fallbackReason = answer.metadata?.fallbackReason

  // Process answer text to extract citations
  const processAnswerText = (text: string) => {
    // Citation markers are already in the text as [1], [2], etc.
    return text
  }

  return (
    <AnswerFirstLayout>
      <div className="p-6 md:p-8">
        {/* Fallback Warning */}
        {usedFallback && (
          <div className="mb-6 p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
            <div className="flex items-start gap-3">
              <svg
                className="w-5 h-5 text-yellow-600 dark:text-yellow-400 mt-0.5 flex-shrink-0"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                  clipRule="evenodd"
                />
              </svg>
              <div className="flex-1">
                <h4 className="text-sm font-semibold text-yellow-800 dark:text-yellow-300 mb-1">
                  Limited Sources
                </h4>
                <p className="text-sm text-yellow-700 dark:text-yellow-400">
                  {fallbackReason || 'This answer uses AI knowledge. For verified sources, configure web search APIs (TAVILY_API_KEY or BRAVE_API_KEY).'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Source Count Badge */}
        {answer.citations && answer.citations.length > 0 && (
          <div className="mb-4 flex items-center gap-2">
            <span className="text-sm text-gray-600 dark:text-gray-400">
              {answer.citations.length} source{answer.citations.length !== 1 ? 's' : ''}
            </span>
            {usedFallback && (
              <span className="text-xs px-2 py-1 bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400 rounded-full">
                AI Knowledge
              </span>
            )}
          </div>
        )}

        {/* Answer Text */}
        <div className="prose prose-lg dark:prose-invert max-w-none">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              code({ node, inline, className, children, ...props }: any) {
                const match = /language-(\w+)/.exec(className || '')
                return !inline && match ? (
                  <SyntaxHighlighter
                    style={vscDarkPlus}
                    language={match[1]}
                    PreTag="div"
                    className="rounded-lg"
                    {...props}
                  >
                    {String(children).replace(/\n$/, '')}
                  </SyntaxHighlighter>
                ) : (
                  <code className={className} {...props}>
                    {children}
                  </code>
                )
              },
              // Custom rendering for citations
              text({ node, children }: any) {
                // Check if text contains citation markers
                const text = String(children)
                if (text.match(/\[\d+\]/)) {
                  return <span>{text}</span>
                }
                return <>{children}</>
              },
            }}
          >
            {processAnswerText(answer.answer)}
          </ReactMarkdown>
        </div>

        {/* Inline Citations */}
        {answer.citations && answer.citations.length > 0 && (
          <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
            <InlineCitations
              answerText={answer.answer}
              citations={answer.citations}
            />
          </div>
        )}

        {/* Follow-up Questions */}
        {answer.followups && answer.followups.length > 0 && (
          <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
            <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
              Follow-up Questions
            </h3>
            <div className="flex flex-wrap gap-2">
              {answer.followups.map((followup, index) => (
                <button
                  key={index}
                  className="px-3 py-1.5 text-sm bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
                >
                  {followup}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </AnswerFirstLayout>
  )
}
