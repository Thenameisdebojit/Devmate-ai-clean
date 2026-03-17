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
import TrustMetricsBar from './TrustMetricsBar'
import AnswerFeedbackBar from './AnswerFeedbackBar'
import { GroundedAnswer } from '@/lib/kre/generation/types'
import { useTTS, stripMarkdownForTTS } from '@/app/hooks/useTTS'

interface KREAnswerDisplayProps {
  answer: GroundedAnswer
  query?: string
  /** Unique id for this answer (for "Was this accurate?" feedback). When set, feedback bar is shown. */
  answerId?: string
  onCitationClick?: (index: number) => void
}

export default function KREAnswerDisplay({ answer, query, answerId, onCitationClick }: KREAnswerDisplayProps) {
  const { speak, stop, isSpeaking } = useTTS()
  const answerText = answer.answer?.trim() || ''
  
  // CRITICAL FIX: Always show answer if it exists, even if it's short or contains warnings
  // Only show empty state if answer is truly empty
  if (!answerText || answerText.length === 0) {
    return (
      <AnswerFirstLayout>
        <div className="p-6">
          <p className="text-gray-600 dark:text-gray-400">
            No answer generated. Please try rephrasing your query or check your search scope.
          </p>
        </div>
      </AnswerFirstLayout>
    )
  }
  
  // Clean answer text (remove warning prefix if present, but keep the rest)
  let cleanAnswer = answerText
  
  // Only remove warning if it's at the very start and there's more content
  if (answerText.startsWith('⚠️')) {
    const parts = answerText.split('\n\n')
    if (parts.length > 1) {
      const afterWarning = parts.slice(1).join('\n\n')
      if (afterWarning.trim().length > 20) {
        cleanAnswer = afterWarning.trim()
      }
    } else {
      // If it's just the warning, try to remove it but keep something
      cleanAnswer = answerText.replace(/⚠️\s*\*\*Limited Sources\*\*[^.]*\./g, '').trim()
      if (cleanAnswer.length < 20) {
        // If removal left nothing, use original
        cleanAnswer = answerText
      }
    }
  }
  
  // Ensure we always have content to display
  if (cleanAnswer.length < 20) {
    cleanAnswer = answerText
  }

  return (
    <AnswerFirstLayout>
      <div>
        {/* Read aloud (TTS) + Trust Metrics */}
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => (isSpeaking ? stop() : speak(stripMarkdownForTTS(cleanAnswer)))}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
            aria-label={isSpeaking ? 'Stop speaking' : 'Read aloud'}
            title={isSpeaking ? 'Stop speaking' : 'Read aloud'}
          >
            {isSpeaking ? (
              <>
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
                Stop
              </>
            ) : (
              <>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" /></svg>
                Read aloud
              </>
            )}
          </button>
        </div>
        {answer.confidence !== undefined && (
          <div className="mb-6">
            <TrustMetricsBar
              confidence={answer.confidence}
              hallucinationScore={answer.metadata?.hallucinationScore}
              consensusScore={answer.metadata?.consensusScore}
              confidenceLevel={answer.metadata?.confidenceLevel}
            />
          </div>
        )}

        {/* Answer Text - Perplexity-style clean formatting */}
        <div className="prose prose-lg dark:prose-invert max-w-none 
                        prose-p:text-gray-900 dark:prose-p:text-gray-100
                        prose-p:leading-[1.6] prose-p:text-base prose-p:mb-4
                        prose-headings:font-semibold prose-headings:text-gray-900 dark:prose-headings:text-gray-100 prose-headings:mb-3 prose-headings:mt-6
                        prose-h3:text-xl prose-h4:text-lg
                        prose-strong:text-gray-900 dark:prose-strong:text-gray-100
                        prose-a:text-[#21808d] dark:prose-a:text-[#21808d] prose-a:no-underline hover:prose-a:underline
                        prose-ul:list-disc prose-ul:ml-6 prose-ul:mb-4
                        prose-ol:list-decimal prose-ol:ml-6 prose-ol:mb-4
                        prose-li:mb-2">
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
                    className="rounded-lg my-4"
                    {...props}
                  >
                    {String(children).replace(/\n$/, '')}
                  </SyntaxHighlighter>
                ) : (
                  <code className={`${className} bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 rounded text-sm`} {...props}>
                    {children}
                  </code>
                )
              },
              // Enhanced paragraph rendering
              p({ node, children }: any) {
                return <p className="mb-4 leading-relaxed">{children}</p>
              },
              // Enhanced heading rendering
              h1({ node, children }: any) {
                return <h1 className="text-2xl font-semibold mb-4 mt-6 first:mt-0">{children}</h1>
              },
              h2({ node, children }: any) {
                return <h2 className="text-xl font-semibold mb-3 mt-5 first:mt-0">{children}</h2>
              },
              h3({ node, children }: any) {
                return <h3 className="text-lg font-semibold mb-2 mt-4 first:mt-0">{children}</h3>
              },
              // Custom rendering for citations (keep inline)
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
            {cleanAnswer}
          </ReactMarkdown>
        </div>

        {/* Inline Citations - Perplexity-style (small, inline, no label) */}
        {answer.citations && answer.citations.length > 0 && (
          <div className="mt-6 pt-4 border-t border-gray-200/50 dark:border-gray-800/50">
            <InlineCitations
              answerText={cleanAnswer}
              citations={answer.citations}
              onCitationClick={onCitationClick}
            />
          </div>
        )}

        {/* Was this accurate? — Phase 2 production feedback */}
        {answerId && (
          <AnswerFeedbackBar answerId={answerId} query={query} showComment={true} />
        )}
      </div>
    </AnswerFirstLayout>
  )
}
