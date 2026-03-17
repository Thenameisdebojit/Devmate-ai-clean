/**
 * Trust Metrics Bar
 * Displays confidence, hallucination score, and consensus score for answer trustworthiness
 * Phase 3 - Product Feature: Wire backend trust metrics to frontend UI
 */

'use client'

import ConfidenceBar from './ConfidenceBar'

interface TrustMetricsBarProps {
  confidence: number
  hallucinationScore?: number // 0-1, lower is better
  consensusScore?: number // 0-1, fraction of sources agreeing
  confidenceLevel?: 'low' | 'medium' | 'high'
}

export default function TrustMetricsBar({
  confidence,
  hallucinationScore,
  consensusScore,
  confidenceLevel,
}: TrustMetricsBarProps) {
  return (
    <div className="space-y-4">
      {/* Main Confidence Bar */}
      <ConfidenceBar confidence={confidence} showDetails={true} />

      {/* Additional Trust Metrics: only hallucination and consensus (confidence already shown above) */}
      {(hallucinationScore !== undefined || consensusScore !== undefined) && (
        <div className="pt-4 border-t border-gray-200/50 dark:border-gray-800/50 space-y-3">
          <h4 className="text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide">
            Trust Metrics
          </h4>

          {/* Hallucination Score */}
          {hallucinationScore !== undefined && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  Hallucination Risk
                </span>
                <span
                  className={`text-sm font-semibold ${
                    hallucinationScore < 0.2
                      ? 'text-green-600 dark:text-green-400'
                      : hallucinationScore < 0.5
                      ? 'text-yellow-600 dark:text-yellow-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {Math.round(hallucinationScore * 100)}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    hallucinationScore < 0.2
                      ? 'bg-green-500'
                      : hallucinationScore < 0.5
                      ? 'bg-yellow-500'
                      : 'bg-red-500'
                  }`}
                  style={{ width: `${Math.round(hallucinationScore * 100)}%` }}
                />
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-400">
                {hallucinationScore < 0.2
                  ? 'Low risk: Answer is well-grounded in sources.'
                  : hallucinationScore < 0.5
                  ? 'Moderate risk: Some claims may need verification.'
                  : 'High risk: Significant portions may be unsupported.'}
              </p>
            </div>
          )}

          {/* Consensus Score */}
          {consensusScore !== undefined && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  Source Consensus
                </span>
                <span
                  className={`text-sm font-semibold ${
                    consensusScore > 0.7
                      ? 'text-green-600 dark:text-green-400'
                      : consensusScore > 0.4
                      ? 'text-yellow-600 dark:text-yellow-400'
                      : 'text-gray-600 dark:text-gray-400'
                  }`}
                >
                  {Math.round(consensusScore * 100)}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    consensusScore > 0.7
                      ? 'bg-green-500'
                      : consensusScore > 0.4
                      ? 'bg-yellow-500'
                      : 'bg-gray-400'
                  }`}
                  style={{ width: `${Math.round(consensusScore * 100)}%` }}
                />
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-400">
                {consensusScore > 0.7
                  ? 'High consensus: Multiple sources agree on key claims.'
                  : consensusScore > 0.4
                  ? 'Moderate consensus: Some agreement among sources.'
                  : 'Low consensus: Sources may conflict or be limited.'}
              </p>
            </div>
          )}

        </div>
      )}
    </div>
  )
}
