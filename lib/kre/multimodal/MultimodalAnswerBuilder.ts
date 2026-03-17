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
import { KREPDFProcessor } from './KREPDFProcessor'
import { KREImageProcessor } from './KREImageProcessor'
import { AudioProcessor } from './AudioProcessor'

export class MultimodalAnswerBuilder {
  private textEngine: TextAnswerEngine
  private pdfGenerator: PDFGenerator
  private imageSystem: ImageAnswerSystem
  private krePdfProcessor: KREPDFProcessor
  private kreImageProcessor: KREImageProcessor
  private audioProcessor: AudioProcessor

  constructor() {
    this.textEngine = new TextAnswerEngine()
    this.pdfGenerator = new PDFGenerator()
    this.imageSystem = new ImageAnswerSystem()
    this.krePdfProcessor = new KREPDFProcessor()
    this.kreImageProcessor = new KREImageProcessor()
    this.audioProcessor = new AudioProcessor()
  }

  /**
   * Build multimodal answer from grounded answer
   */
  async build(
    groundedAnswer: GroundedAnswer,
    context: BuiltContext,
    query: string,
    format: AnswerFormat = 'all',
    userId?: string,
    groupIds?: string[]
  ): Promise<MultimodalAnswer> {
    const startTime = Date.now()
    const generatedFormats: AnswerFormat[] = []
    let pdfGenerated = false
    let imageCount = 0

    // Determine which formats to generate
    const shouldGeneratePDF = format === 'pdf' || format === 'all'
    const shouldGenerateImages = format === 'images' || format === 'all'
    const shouldProcessAudio = format === 'audio' || format === 'all'

    // Always generate text answer (never fails)
    const textStartTime = Date.now()
    const textAnswer = this.textEngine.generate(groundedAnswer, query)
    generatedFormats.push('text')
    const textTime = Date.now() - textStartTime

    // Generate PDF if requested
    let pdfAnswer: MultimodalAnswer['pdf'] | undefined
    if (shouldGeneratePDF) {
      const pdfStartTime = Date.now()
      try {
        pdfAnswer = await this.pdfGenerator.generate(groundedAnswer, query)
        pdfGenerated = !!pdfAnswer
        if (pdfGenerated) {
          generatedFormats.push('pdf')
        }
        const pdfTime = Date.now() - pdfStartTime
        console.log('[MultimodalAnswerBuilder]', JSON.stringify({
          stage: 'pdf_generation',
          success: pdfGenerated,
          timeMs: pdfTime,
          timestamp: Date.now()
        }))
      } catch (error: any) {
        console.warn('[MultimodalAnswerBuilder] PDF generation failed:', error.message)
        console.log('[MultimodalAnswerBuilder]', JSON.stringify({
          stage: 'pdf_generation',
          success: false,
          error: error.message,
          timestamp: Date.now()
        }))
      }
    }

    // Collect images if requested
    let images: MultimodalAnswer['images'] = []
    if (shouldGenerateImages) {
      const imageStartTime = Date.now()
      try {
        if (userId) {
          images = await this.imageSystem.collectImages(
            groundedAnswer,
            context,
            query,
            userId,
            groupIds
          )
        } else {
          // Fallback: collect from context only (no web retrieval)
          images = await this.imageSystem.collectImages(
            groundedAnswer,
            context,
            query,
            'system',
            []
          )
        }
        imageCount = images.length
        if (imageCount > 0) {
          generatedFormats.push('images')
        }
        const imageTime = Date.now() - imageStartTime
        console.log('[MultimodalAnswerBuilder]', JSON.stringify({
          stage: 'image_collection',
          success: true,
          imageCount,
          timeMs: imageTime,
          timestamp: Date.now()
        }))
      } catch (error: any) {
        console.warn('[MultimodalAnswerBuilder] Image collection failed:', error.message)
        console.log('[MultimodalAnswerBuilder]', JSON.stringify({
          stage: 'image_collection',
          success: false,
          error: error.message,
          timestamp: Date.now()
        }))
      }
    }

    // Process audio if requested (from context citations with audio URLs)
    let audioAnswer: MultimodalAnswer['audio'] | undefined
    if (shouldProcessAudio) {
      const audioStartTime = Date.now()
      try {
        // Look for audio URLs in context citations
        const audioCitations = context.citations.filter(c => {
          const url = c.url || ''
          return url.match(/\.(mp3|wav|m4a|ogg|flac|webm)(\?|$)/i)
        })

        if (audioCitations.length > 0) {
          // Process first audio file found
          const audioUrl = audioCitations[0].url
          if (audioUrl) {
            const audioResponse = await fetch(audioUrl, { signal: AbortSignal.timeout(30000) })
            if (audioResponse.ok) {
              const audioBuffer = Buffer.from(await audioResponse.arrayBuffer())
              const mimeType = audioResponse.headers.get('content-type') || 'audio/mpeg'
              
              const transcription = await this.audioProcessor.transcribe(audioBuffer, mimeType)
              audioAnswer = {
                transcription: transcription.text,
                language: transcription.language,
                duration: transcription.duration,
                segments: transcription.segments,
                confidence: transcription.confidence,
                provider: transcription.provider,
              }
              generatedFormats.push('audio')
            }
          }
        }
        const audioTime = Date.now() - audioStartTime
        console.log('[MultimodalAnswerBuilder]', JSON.stringify({
          stage: 'audio_processing',
          success: !!audioAnswer,
          timeMs: audioTime,
          timestamp: Date.now()
        }))
      } catch (error: any) {
        console.warn('[MultimodalAnswerBuilder] Audio processing failed:', error.message)
        console.log('[MultimodalAnswerBuilder]', JSON.stringify({
          stage: 'audio_processing',
          success: false,
          error: error.message,
          timestamp: Date.now()
        }))
      }
    }

    const totalTime = Date.now() - startTime

    console.log('[MultimodalAnswerBuilder]', JSON.stringify({
      stage: 'build_complete',
      formatRequested: format,
      formatsGenerated: generatedFormats,
      pdfGenerated,
      imageCount,
      audioTranscribed: !!audioAnswer,
      textTimeMs: textTime,
      totalTimeMs: totalTime,
      timestamp: Date.now()
    }))

    return {
      text: textAnswer,
      pdf: pdfAnswer,
      images,
      audio: audioAnswer,
      confidence: groundedAnswer.confidence,
      metadata: {
        generatedAt: new Date(),
        formats: generatedFormats,
        query,
        pdfGenerated,
        imageCount,
        audioTranscribed: !!audioAnswer,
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
