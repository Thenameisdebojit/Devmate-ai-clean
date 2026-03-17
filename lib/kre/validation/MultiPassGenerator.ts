/**
 * Multi-Pass Generator
 * Generates multiple answer variants and selects the best one
 */

import { GroundedAnswer, GenerationInput } from '../generation/types'
import { BuiltContext } from '../context/types'
import { GroundedGenerator } from '../generation/GroundedGenerator'
import { ModelConfig } from '../generation/types'

export interface MultiPassOptions {
  enabled?: boolean
  maxVariants?: number
  confidenceThreshold?: number
  timeout?: number
}

export class MultiPassGenerator {
  private groundedGenerator: GroundedGenerator
  private defaultOptions: Required<MultiPassOptions> = {
    enabled: true,
    maxVariants: 3,
    confidenceThreshold: 0.8,
    timeout: 30000, // 30 seconds
  }

  constructor() {
    this.groundedGenerator = new GroundedGenerator()
  }

  /**
   * Generate answer with multi-pass validation
   */
  async generate(
    question: string,
    context: BuiltContext,
    normalizedQuery: any,
    input: GenerationInput,
    model: ModelConfig,
    options: MultiPassOptions = {}
  ): Promise<GroundedAnswer> {
    const opts = { ...this.defaultOptions, ...options }

    // Check if multi-pass is enabled
    if (!opts.enabled || process.env.KRE_MULTI_PASS_ENABLED === 'false') {
      // Single-pass generation
      return await this.groundedGenerator.generate(question, context, normalizedQuery)
    }

    // Pass 1: Initial generation
    const pass1Answer = await this.groundedGenerator.generate(question, context, normalizedQuery)

    // If confidence is high enough, return immediately
    if (pass1Answer.confidence >= opts.confidenceThreshold) {
      return pass1Answer
    }

    // Pass 2: Generate multiple variants
    const variants = await this.generateVariants(
      question,
      context,
      normalizedQuery,
      input,
      model,
      opts.maxVariants,
      opts.timeout
    )

    // Pass 3: Self-consistency check
    const { SelfConsistencyChecker } = await import('./SelfConsistencyChecker')
    const consistencyChecker = new SelfConsistencyChecker()
    const consensus = consistencyChecker.checkConsistency(variants)

    // If consensus is high, use consensus answer
    if (consensus.consensusScore >= 0.66) {
      // Pass 4: Fact verification
      const { FactVerifier } = await import('./FactVerifier')
      const factVerifier = new FactVerifier()
      const verified = await factVerifier.verify(consensus.consensusAnswer, context)

      if (verified.allVerified) {
        return {
          ...consensus.consensusAnswer,
          confidence: Math.min(consensus.consensusAnswer.confidence + 0.1, 1.0),
          metadata: {
            ...consensus.consensusAnswer.metadata,
            multiPass: true,
            consensusScore: consensus.consensusScore,
            factVerified: true,
          },
        }
      }
    }

    // Fallback to best variant or pass 1 answer
    return pass1Answer.confidence > consensus.consensusAnswer.confidence
      ? pass1Answer
      : consensus.consensusAnswer
  }

  /**
   * Generate multiple variants in parallel
   */
  private async generateVariants(
    question: string,
    context: BuiltContext,
    normalizedQuery: any,
    input: GenerationInput,
    model: ModelConfig,
    count: number,
    timeout: number
  ): Promise<GroundedAnswer[]> {
    const promises = Array(count)
      .fill(null)
      .map(() =>
        Promise.race([
          this.groundedGenerator.generate(question, context, normalizedQuery),
          new Promise<GroundedAnswer>((_, reject) =>
            setTimeout(() => reject(new Error('Generation timeout')), timeout)
          ),
        ])
      )

    const results = await Promise.allSettled(promises)
    return results
      .filter((r): r is PromiseFulfilledResult<GroundedAnswer> => r.status === 'fulfilled')
      .map(r => r.value)
  }
}
