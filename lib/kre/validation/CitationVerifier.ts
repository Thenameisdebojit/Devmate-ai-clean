/**
 * Citation Verifier
 * Verifies that citations are accurate and match claims
 */

import { GroundedAnswer } from '../generation/types'
import { BuiltContext } from '../context/types'
import { ContextChunk } from '../types'

export interface CitationVerificationResult {
  allVerified: boolean
  verifiedCitations: number[]
  unverifiedCitations: number[]
  accuracyScore: number // 0-1
}

export class CitationVerifier {
  /**
   * Verify citations in answer
   */
  verify(
    answer: GroundedAnswer,
    context: BuiltContext,
    chunks: ContextChunk[]
  ): CitationVerificationResult {
    if (answer.citations.length === 0) {
      return {
        allVerified: false,
        verifiedCitations: [],
        unverifiedCitations: [],
        accuracyScore: 0.0,
      }
    }

    const verifiedCitations: number[] = []
    const unverifiedCitations: number[] = []

    // Check each citation
    for (const citation of answer.citations) {
      const chunk = chunks.find(c => c.metadata?.chunkId === citation.chunk_id) ||
        chunks[citation.chunk_id - 1] // Fallback to index

      if (chunk) {
        // Verify citation content matches claim
        const claimText = this.extractClaimForCitation(answer.answer, citation.chunk_id)
        if (this.verifyCitationMatch(claimText, chunk.content)) {
          verifiedCitations.push(citation.chunk_id)
        } else {
          unverifiedCitations.push(citation.chunk_id)
        }
      } else {
        unverifiedCitations.push(citation.chunk_id)
      }
    }

    const accuracyScore = verifiedCitations.length / answer.citations.length

    return {
      allVerified: unverifiedCitations.length === 0,
      verifiedCitations,
      unverifiedCitations,
      accuracyScore,
    }
  }

  /**
   * Extract claim text associated with a citation
   */
  private extractClaimForCitation(answer: string, citationId: number): string {
    // Find sentence containing citation marker [citationId]
    const citationRegex = new RegExp(`[^.!?]*\\[${citationId}\\][^.!?]*[.!?]`, 'g')
    const match = answer.match(citationRegex)
    return match ? match[0] : ''
  }

  /**
   * Verify that citation content matches claim
   */
  private verifyCitationMatch(claim: string, citationContent: string): boolean {
    // Simple keyword matching
    const claimWords = claim.toLowerCase().split(/\s+/).filter(w => w.length > 3)
    const citationWords = citationContent.toLowerCase().split(/\s+/)

    const matchingWords = claimWords.filter(word => citationWords.includes(word))
    const matchRatio = matchingWords.length / claimWords.length

    return matchRatio >= 0.3 // At least 30% word overlap
  }
}
