/**
 * Search Error State
 * Production-grade error display: clear messaging, retry, dismiss, a11y
 */

'use client'

interface SearchErrorStateProps {
  message: string
  onRetry?: () => void
  onDismiss?: () => void
  onOpenAuth?: () => void
}

function getTitle(message: string): string {
  if (message.includes('Not authenticated')) return 'Authentication Required'
  if (message.includes('disabled') || message.includes('503')) return 'Service Temporarily Unavailable'
  if (message.includes('network') || message.includes('fetch')) return 'Connection Error'
  if (message.includes('No AI models') || message.includes('OPENAI_API_KEY') || message.includes('GEMINI_API_KEY') || message.includes('ANTHROPIC_API_KEY')) return 'AI model not configured'
  if (message.includes('Queue name cannot contain')) return 'Search Error'
  return 'Search Error'
}

function getBody(message: string): string {
  if (message.includes('Not authenticated')) return 'Please sign in to use the search feature.'
  if (message.includes('disabled') || message.includes('503')) return 'The search service is currently unavailable. Please try again in a few moments.'
  if (message.includes('network') || message.includes('fetch')) return 'Unable to connect to the server. Check your internet connection and try again.'
  if (message.includes('No AI models') || message.includes('OPENAI_API_KEY') || message.includes('GEMINI_API_KEY') || message.includes('ANTHROPIC_API_KEY')) return message
  if (message.includes('Queue name cannot contain')) return 'A server configuration issue was fixed. Please try again; if it persists, restart the dev server.'
  return message || 'Something went wrong while searching. Please try again.'
}

function showConfigHint(message: string): boolean {
  return !!(message.includes('No AI models') || message.includes('OPENAI_API_KEY') || message.includes('GEMINI_API_KEY') || message.includes('ANTHROPIC_API_KEY'))
}

export default function SearchErrorState({ message, onRetry, onDismiss, onOpenAuth }: SearchErrorStateProps) {
  const title = getTitle(message)
  const body = getBody(message)

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="max-w-[896px] mx-auto px-4 md:px-6 py-8"
    >
      <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl">
        <div className="flex items-start gap-3">
          <svg
            className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <div className="flex-1 min-w-0">
            <p className="font-medium text-red-800 dark:text-red-300 mb-1">{title}</p>
            <p className="text-sm text-red-700 dark:text-red-400 mb-3">{body}</p>
            {showConfigHint(message) && (
              <p className="text-xs text-red-600/90 dark:text-red-400/90 mb-3 mt-1">
                How to fix: Add one of the keys to{' '}
                <code className="bg-red-100/50 dark:bg-red-900/30 px-1 rounded">.env.local</code>{' '}
                (e.g. <code className="bg-red-100/50 dark:bg-red-900/30 px-1 rounded">OPENAI_API_KEY=sk-...</code>), then restart the dev server.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {message.includes('Not authenticated') && onOpenAuth && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-3 py-1.5 text-sm font-medium text-white bg-[#21808d] hover:bg-[#1a6b77] rounded-lg transition-colors"
                >
                  Sign In
                </button>
              )}
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="px-3 py-1.5 text-sm font-medium text-red-800 dark:text-red-300 bg-red-100 dark:bg-red-900/30 hover:bg-red-200 dark:hover:bg-red-900/50 rounded-lg transition-colors"
                >
                  Try Again
                </button>
              )}
              {onDismiss && (
                <button
                  type="button"
                  onClick={onDismiss}
                  className="px-3 py-1.5 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700/50 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
