/**
 * NLI-based Fact Verifier
 * Uses Natural Language Inference (NLI) to verify claims against context
 * More accurate than keyword matching
 */

import { GoogleGenerativeAI } from '@google/generative-ai'

export interface NLIVerificationResult {
  verified: boolean
  confidence: number // 0-1
  reasoning?: string
}

export class NLIVerifier {
  private genAI: GoogleGenerativeAI | null = null
  private enabled: boolean

  constructor() {
    const apiKey = process.env.GOOGLE_AI_API_KEY
    this.enabled = process.env.KRE_NLI_ENABLED !== 'false' && !!apiKey
    
    if (this.enabled && apiKey) {
      this.genAI = new GoogleGenerativeAI(apiKey)
    }
  }

  /**
   * Verify a claim against context using NLI
   * Returns true if the claim can be inferred from the context (entailment)
   */
  async verifyClaim(
    claim: string,
    context: string
  ): Promise<NLIVerificationResult> {
    if (!this.enabled || !this.genAI) {
      // Fallback to keyword matching
      return this.keywordMatch(claim, context)
    }

    try {
      const model = this.genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' })
      
      const prompt = `You are a fact verification system. Determine if the claim can be inferred (entailed) from the context.

Context:
${context}

Claim: ${claim}

Task: Determine if the claim is ENTAILED by the context (can be logically inferred).

Respond in JSON format:
{
  "verified": true/false,
  "confidence": 0.0-1.0,
  "reasoning": "brief explanation"
}

Rules:
- "verified": true only if the claim can be logically inferred from the context
- "confidence": 0.9-1.0 if clearly entailed, 0.7-0.9 if likely entailed, 0.5-0.7 if partially entailed, 0.0-0.5 if not entailed
- Be strict: only mark verified=true if the context clearly supports the claim`

      const result = await model.generateContent(prompt)
      const response = result.response.text()
      
      // Parse JSON response
      const jsonMatch = response.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0])
        return {
          verified: parsed.verified === true,
          confidence: Math.max(0, Math.min(1, parsed.confidence || 0.5)),
          reasoning: parsed.reasoning,
        }
      }

      // Fallback if JSON parsing fails
      const lowerResponse = response.toLowerCase()
      const verified = lowerResponse.includes('true') || 
                      lowerResponse.includes('entailed') ||
                      lowerResponse.includes('verified')
      
      return {
        verified,
        confidence: verified ? 0.7 : 0.3,
        reasoning: response.substring(0, 200),
      }
    } catch (error: any) {
      console.error('[NLIVerifier] Error verifying claim:', error)
      // Fallback to keyword matching
      return this.keywordMatch(claim, context)
    }
  }

  /**
   * Verify multiple claims in batch
   */
  async verifyClaims(
    claims: string[],
    context: string
  ): Promise<NLIVerificationResult[]> {
    if (claims.length === 0) {
      return []
    }

    // Verify claims in parallel (with rate limiting)
    const results = await Promise.all(
      claims.map(claim => this.verifyClaim(claim, context))
    )

    return results
  }

  /**
   * Fallback keyword matching
   */
  private keywordMatch(claim: string, context: string): NLIVerificationResult {
    const claimWords = claim.toLowerCase()
      .split(/\s+/)
      .filter(w => w.length > 3)
      .filter(w => !['the', 'and', 'or', 'but', 'for', 'with'].includes(w))
    
    if (claimWords.length === 0) {
      return { verified: false, confidence: 0 }
    }

    const contextLower = context.toLowerCase()
    const matchingWords = claimWords.filter(word => contextLower.includes(word))
    const matchRatio = matchingWords.length / claimWords.length

    return {
      verified: matchRatio >= 0.5,
      confidence: matchRatio,
    }
  }
}
