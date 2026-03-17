/**
 * Fact Verifier
 * Verifies factual claims in answers against retrieved context
 */

import { GroundedAnswer } from '../generation/types'
import { BuiltContext } from '../context/types'
import { ClaimExtractor } from './ClaimExtractor'
import { NLIVerifier } from './NLIVerifier'

export interface VerificationResult {
  allVerified: boolean
  verifiedClaims: string[]
  unverifiedClaims: string[]
  verificationScore: number // 0-1
}

export class FactVerifier {
  private claimExtractor: ClaimExtractor
  private nliVerifier: NLIVerifier

  constructor() {
    this.claimExtractor = new ClaimExtractor()
    this.nliVerifier = new NLIVerifier()
  }

  /**
   * Verify facts in answer against context
   */
  async verify(
    answer: GroundedAnswer,
    context: BuiltContext
  ): Promise<VerificationResult> {
    // Extract factual claims from answer
    const claims = this.claimExtractor.extract(answer.answer)

    if (claims.length === 0) {
      return {
        allVerified: true,
        verifiedClaims: [],
        unverifiedClaims: [],
        verificationScore: 1.0,
      }
    }

    // Build context text for verification
    const contextText = context.citations
      .map(cite => cite.text || '')
      .join(' ')
      .toLowerCase()

    // Verify each claim using NLI
    const verifiedClaims: string[] = []
    const unverifiedClaims: string[] = []

    // Use NLI for verification (more accurate than keyword matching)
    const verificationResults = await this.nliVerifier.verifyClaims(claims, contextText)
    
    for (let i = 0; i < claims.length; i++) {
      const result = verificationResults[i]
      if (result.verified && result.confidence >= 0.6) {
        verifiedClaims.push(claims[i])
      } else {
        unverifiedClaims.push(claims[i])
      }
    }

    const verificationScore = verifiedClaims.length / claims.length

    return {
      allVerified: unverifiedClaims.length === 0,
      verifiedClaims,
      unverifiedClaims,
      verificationScore,
    }
  }

  /**
   * Verify a single claim against context (legacy method, now uses NLI)
   */
  private async verifyClaim(claim: string, contextText: string): Promise<boolean> {
    const result = await this.nliVerifier.verifyClaim(claim, contextText)
    return result.verified && result.confidence >= 0.6
  }
}
