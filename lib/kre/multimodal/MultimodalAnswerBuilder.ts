/**
 * Multimodal Answer Builder
 * Orchestrates all format generators and returns unified answer object
 */

import { GroundedAnswer } from '../generation/types'
import { BuiltContext } from '../context/types'
import { MultimodalAnswer, AnswerFormat } from './types'
import { TextAnswerEngine } from './TextAnswerEngine'
import { PDFGenerator } from './PDFGenerator'
import { ImageAnswerSystem } from './ImageAnswerSystem'

export class MultimodalAnswerBuilder {
  private textEngine: TextAnswerEngine
  private pdfGenerator: PDFGenerator
  private imageSystem: ImageAnswerSystem

  constructor() {
    this.textEngine = new TextAnswerEngine()
    this.pdfGenerator = new PDFGenerator()
    this.imageSystem = new ImageAnswerSystem()
  }

  /**
   * Build multimodal answer from grounded answer
   */
  async build(
    groundedAnswer: GroundedAnswer,
    context: BuiltContext,
    query: string,
    formats: AnswerFormat[] = ['text']
  ): Promise<MultimodalAnswer> {
    const generatedFormats: AnswerFormat[] = []

    // Always generate text answer
    const textAnswer = this.textEngine.generate(groundedAnswer, query)
    generatedFormats.push('text')

    // Generate PDF if requested
    let pdfAnswer: MultimodalAnswer['pdf'] | undefined
    if (formats.includes('pdf') || formats.includes('all')) {
      try {
        pdfAnswer = await this.pdfGenerator.generate(groundedAnswer, query)
        generatedFormats.push('pdf')
      } catch (error: any) {
        console.warn('[MultimodalAnswerBuilder] PDF generation failed:', error.message)
      }
    }

    // Collect images if requested
    let images: MultimodalAnswer['images'] = []
    if (formats.includes('images') || formats.includes('all')) {
      try {
        images = this.imageSystem.collectImages(groundedAnswer, context)
        if (images.length > 0) {
          generatedFormats.push('images')
        }
      } catch (error: any) {
        console.warn('[MultimodalAnswerBuilder] Image collection failed:', error.message)
      }
    }

    return {
      text: textAnswer,
      pdf: pdfAnswer,
      images,
      confidence: groundedAnswer.confidence,
      metadata: {
        generatedAt: new Date(),
        formats: generatedFormats,
        query,
      },
    }
  }

  /**
   * Build text-only answer (fast path)
   */
  buildTextOnly(groundedAnswer: GroundedAnswer, query: string): MultimodalAnswer {
    const textAnswer = this.textEngine.generate(groundedAnswer, query)

    return {
      text: textAnswer,
      images: [],
      confidence: groundedAnswer.confidence,
      metadata: {
        generatedAt: new Date(),
        formats: ['text'],
        query,
      },
    }
  }
}
