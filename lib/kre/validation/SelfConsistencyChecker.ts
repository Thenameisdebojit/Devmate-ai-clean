/**
 * Self-Consistency Checker
 * Compares multiple answer variants and finds consensus
 */

import { GroundedAnswer } from '../generation/types'

export interface ConsistencyResult {
  consensusAnswer: GroundedAnswer
  consensusScore: number // 0-1, percentage of variants that agree
  variantScores: number[] // Similarity scores for each variant
}

export class SelfConsistencyChecker {
  /**
   * Check consistency across multiple answer variants
   */
  checkConsistency(variants: GroundedAnswer[]): ConsistencyResult {
    if (variants.length === 0) {
      throw new Error('No variants provided for consistency check')
    }

    if (variants.length === 1) {
      return {
        consensusAnswer: variants[0],
        consensusScore: 1.0,
        variantScores: [1.0],
      }
    }

    // Calculate pairwise similarity scores
    const similarityMatrix: number[][] = []
    for (let i = 0; i < variants.length; i++) {
      similarityMatrix[i] = []
      for (let j = 0; j < variants.length; j++) {
        if (i === j) {
          similarityMatrix[i][j] = 1.0
        } else {
          similarityMatrix[i][j] = this.calculateSimilarity(
            variants[i].answer,
            variants[j].answer
          )
        }
      }
    }

    // Calculate average similarity for each variant (how similar it is to all others)
    const variantScores = similarityMatrix.map(row =>
      row.reduce((sum, score) => sum + score, 0) / row.length
    )

    // Find variant with highest average similarity (consensus answer)
    const bestIndex = variantScores.indexOf(Math.max(...variantScores))
    const consensusAnswer = variants[bestIndex]

    // Consensus score is the average of all pairwise similarities
    const consensusScore =
      similarityMatrix
        .flat()
        .filter((score, idx) => {
          const i = Math.floor(idx / variants.length)
          const j = idx % variants.length
          return i < j // Only count upper triangle (avoid duplicates)
        })
        .reduce((sum, score) => sum + score, 0) /
      ((variants.length * (variants.length - 1)) / 2)

    return {
      consensusAnswer,
      consensusScore,
      variantScores,
    }
  }

  /**
   * Calculate similarity between two answers (0-1)
   */
  private calculateSimilarity(answer1: string, answer2: string): number {
    // Simple word overlap similarity
    const words1 = new Set(answer1.toLowerCase().split(/\s+/))
    const words2 = new Set(answer2.toLowerCase().split(/\s+/))

    const intersection = new Set([...words1].filter(x => words2.has(x)))
    const union = new Set([...words1, ...words2])

    return union.size > 0 ? intersection.size / union.size : 0
  }
}
