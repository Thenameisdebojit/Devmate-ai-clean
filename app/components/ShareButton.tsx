'use client'

interface ShareButtonProps {
  onClick: () => void
  className?: string
  'aria-label'?: string
}

/** Share icon: arrow pointing right with curved line branching off (matches reference). */
function ShareIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {/* Arrow shaft pointing right */}
      <line x1="6" y1="12" x2="18" y2="12" />
      {/* Arrowhead */}
      <polyline points="14 8 18 12 14 16" />
      {/* Curved line branching off */}
      <path d="M6 12 Q 3 12 5 9" />
    </svg>
  )
}

/**
 * Share button matching reference: dark pill, white icon (arrow right + curve) + "Share" text, flat, no shadow.
 */
export default function ShareButton({ onClick, className = '', 'aria-label': ariaLabel = 'Share' }: ShareButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 px-4 py-2 rounded-full bg-[#2F2F2F] text-white text-sm font-medium hover:bg-[#252525] transition-colors border-0 ${className}`.trim()}
      aria-label={ariaLabel}
    >
      <ShareIcon className="w-4 h-4 flex-shrink-0 text-white" />
      <span>Share</span>
    </button>
  )
}
