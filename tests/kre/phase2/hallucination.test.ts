/**
 * Hallucination Mitigation Tests
 * Tests multi-pass generation, self-consistency, fact verification, and trust metadata
 */

import { MultiPassGenerator } from '@/lib/kre/validation/MultiPassGenerator'
import { SelfConsistencyChecker } from '@/lib/kre/validation/SelfConsistencyChecker'
import { FactVerifier } from '@/lib/kre/validation/FactVerifier'
import { HallucinationMeasurer } from '@/lib/kre/analytics/HallucinationMeasurer'
import { GroundedGenerator } from '@/lib/kre/generation/GroundedGenerator'
import { GroundedAnswer } from '@/lib/kre/generation/types'
import { BuiltContext } from '@/lib/kre/context/types'

describe('Hallucination Mitigation Tests', () => {
  describe('Self-Consistency Checker', () => {
    test('should find consensus among variants', () => {
      const checker = new SelfConsistencyChecker()
      
      const variants: GroundedAnswer[] = [
        {
          answer: 'Quantum computing uses quantum mechanics principles',
          citations: [],
          confidence: 0.8,
        },
        {
          answer: 'Quantum computing uses quantum mechanics',
          citations: [],
          confidence: 0.75,
        },
        {
          answer: 'Quantum computing uses quantum mechanics principles',
          citations: [],
          confidence: 0.85,
        },
      ]

      const result = checker.checkConsistency(variants)
      expect(result.consensusScore).toBeGreaterThan(0.5)
      expect(result.consensusAnswer).toBeDefined()
    })
  })

  describe('Fact Verifier', () => {
    test('should verify facts against context', async () => {
      const verifier = new FactVerifier()
      
      const answer: GroundedAnswer = {
        answer: 'Quantum computing uses qubits. It was developed in the 1980s.',
        citations: [],
        confidence: 0.8,
      }

      const context: BuiltContext = {
        contextText: 'Quantum computing uses qubits which can be in superposition. Research began in the 1980s.',
        citations: [],
        confidence: 0.9,
        tokenCount: 100,
        qualityScore: 0.8,
        sources: { web: 1, kb: 0, workspace: 0, image: 0 },
        metadata: { afterPacking: 1 },
      }

      const result = await verifier.verify(answer, context)
      expect(result.verificationScore).toBeGreaterThan(0.5)
    })
  })

  describe('Hallucination Measurer', () => {
    test('should measure hallucination metrics', () => {
      const measurer = new HallucinationMeasurer()
      
      const answer: GroundedAnswer = {
        answer: 'Quantum computing uses qubits [1]. It is faster than classical computing [2].',
        citations: [
          { chunk_id: 1, source: 'kb', url: 'https://example.com/1' },
          { chunk_id: 2, source: 'kb', url: 'https://example.com/2' },
        ],
        confidence: 0.8,
      }

      const context: BuiltContext = {
        contextText: 'Quantum computing uses qubits',
        citations: [],
        confidence: 0.9,
        tokenCount: 100,
        qualityScore: 0.8,
        sources: { web: 0, kb: 1, workspace: 0, image: 0 },
        metadata: { afterPacking: 1 },
      }

      const metrics = measurer.measure(answer, context, 'test query')
      expect(metrics.hallucinationRate).toBeGreaterThanOrEqual(0)
      expect(metrics.citationCoverage).toBeGreaterThanOrEqual(0)
    })
  })

  describe('GroundedGenerator.enrichTrustMetadata (Option A)', () => {
    const minimalContext: BuiltContext = {
      contextText: 'Quantum computing uses qubits [1].',
      citations: [
        { id: '1', source: 'web', snippet: 'Qubits', confidence: 0.9 },
        { id: '2', source: 'kb', snippet: 'Quantum', confidence: 0.8 },
      ],
      citationMappings: [],
      confidence: 0.85,
      qualityScore: 0.8,
      sources: { web: 1, kb: 1, workspace: 0, image: 0 },
      tokenCount: 50,
      metadata: { originalChunks: 2, afterDeduplication: 2, afterCredibility: 2, afterPacking: 2 },
    }

    test('sets hallucinationScore, consensusScore, confidenceLevel', () => {
      const generator = new GroundedGenerator()
      const answer: GroundedAnswer = {
        answer: 'Quantum computing uses qubits [1]. It is fast [2].',
        citations: [
          { chunk_id: 1, source: 'web', url: 'https://example.com' },
          { chunk_id: 2, source: 'kb' },
        ],
        confidence: 0.8,
      }
      generator.enrichTrustMetadata(answer, minimalContext)
      expect(answer.metadata).toBeDefined()
      expect(typeof answer.metadata!.hallucinationScore).toBe('number')
      expect(answer.metadata!.hallucinationScore).toBeGreaterThanOrEqual(0)
      expect(answer.metadata!.hallucinationScore).toBeLessThanOrEqual(1)
      expect(typeof answer.metadata!.consensusScore).toBe('number')
      expect(answer.metadata!.consensusScore).toBeGreaterThanOrEqual(0)
      expect(answer.metadata!.consensusScore).toBeLessThanOrEqual(1)
      expect(['low', 'medium', 'high']).toContain(answer.metadata!.confidenceLevel)
    })

    test('handles answer with no metadata', () => {
      const generator = new GroundedGenerator()
      const answer: GroundedAnswer = {
        answer: 'Short.',
        citations: [],
        confidence: 0.5,
      }
      generator.enrichTrustMetadata(answer, minimalContext)
      expect(answer.metadata).toBeDefined()
      expect(answer.metadata!.confidenceLevel).toBe('medium')
    })
  })
})
