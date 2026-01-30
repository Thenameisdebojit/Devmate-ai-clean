/**
 * Confidence Indicator
 * Confidence badge component
 */

'use client'

interface ConfidenceIndicatorProps {
  confidence: number
  size?: 'sm' | 'md' | 'lg'
  fallbackUsed?: boolean
}

export default function ConfidenceIndicator({
  confidence,
  size = 'md',
  fallbackUsed = false,
}: ConfidenceIndicatorProps) {
  const percentage = Math.round(confidence * 100)
  const level = confidence >= 0.8 ? 'high' : confidence >= 0.6 ? 'medium' : 'low'
  
  // Adjust level label if fallback was used
  const levelLabel = fallbackUsed && level === 'medium' 
    ? 'Medium (AI Knowledge)' 
    : level === 'high' 
    ? 'High' 
    : level === 'medium' 
    ? 'Medium' 
    : 'Low'

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5',
    md: 'text-sm px-3 py-1',
    lg: 'text-base px-4 py-1.5',
  }

  const colorClasses = {
    high: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400',
    medium: 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400',
    low: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400',
  }

  const levelLabels = {
    high: 'High',
    medium: fallbackUsed ? 'Medium (AI Knowledge)' : 'Medium',
    low: 'Low',
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-full ${sizeClasses[size]} ${colorClasses[level]}`}
      title={`Confidence: ${percentage}% (${levelLabel})${fallbackUsed ? ' - Using AI knowledge' : ''}`}
    >
      <span className="font-semibold">{percentage}%</span>
      <span className="opacity-75">{levelLabels[level]}</span>
    </span>
  )
}
