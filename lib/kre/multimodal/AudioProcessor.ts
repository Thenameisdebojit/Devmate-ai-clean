/**
 * KRE Audio Processor
 * Transcribes audio files using Whisper API (OpenAI) or local Whisper
 * General domain only - maintains strict isolation
 */

export interface AudioTranscriptionResult {
  text: string
  language?: string
  duration?: number
  segments?: Array<{
    start: number
    end: number
    text: string
  }>
  confidence?: number
  provider: 'openai' | 'local-whisper'
}

export class AudioProcessor {
  private openaiApiKey: string | null
  private localWhisperEnabled: boolean

  constructor() {
    this.openaiApiKey = process.env.OPENAI_API_KEY || null
    this.localWhisperEnabled = process.env.LOCAL_WHISPER_ENABLED === 'true'
  }

  /**
   * Transcribe audio file to text
   * Falls back to local Whisper if OpenAI API is unavailable
   */
  async transcribe(
    audioBuffer: Buffer,
    mimeType: string = 'audio/mpeg',
    options: {
      language?: string
      prompt?: string
      responseFormat?: 'json' | 'text' | 'verbose_json'
    } = {}
  ): Promise<AudioTranscriptionResult> {
    // Try OpenAI Whisper API first (best quality)
    if (this.openaiApiKey) {
      try {
        return await this.transcribeWithOpenAI(audioBuffer, mimeType, options)
      } catch (error: any) {
        console.warn('[AudioProcessor] OpenAI Whisper failed, trying local Whisper:', error.message)
        // Fall through to local Whisper
      }
    }

    // Fallback to local Whisper if available
    if (this.localWhisperEnabled) {
      try {
        return await this.transcribeWithLocalWhisper(audioBuffer, mimeType, options)
      } catch (error: any) {
        console.error('[AudioProcessor] Local Whisper failed:', error.message)
        throw new Error(`Audio transcription failed: ${error.message}`)
      }
    }

    throw new Error('No audio transcription provider available. Configure OPENAI_API_KEY or enable LOCAL_WHISPER_ENABLED')
  }

  /**
   * Transcribe using OpenAI Whisper API
   */
  private async transcribeWithOpenAI(
    audioBuffer: Buffer,
    mimeType: string,
    options: {
      language?: string
      prompt?: string
      responseFormat?: 'json' | 'text' | 'verbose_json'
    }
  ): Promise<AudioTranscriptionResult> {
    if (!this.openaiApiKey) {
      throw new Error('OpenAI API key not configured')
    }

    const OpenAI = (await import('openai')).default
    const openai = new OpenAI({ apiKey: this.openaiApiKey })

    // Create File-like object for OpenAI (Node.js compatible)
    // OpenAI SDK accepts File, Blob, or FileData
    const fileData = new Blob([audioBuffer], { type: mimeType }) as any
    fileData.name = 'audio.mp3'

    const response = await openai.audio.transcriptions.create({
      file: fileData,
      model: 'whisper-1',
      language: options.language,
      prompt: options.prompt,
      response_format: options.responseFormat || 'verbose_json',
    })

    // Handle different response formats
    if (typeof response === 'string') {
      return {
        text: response,
        provider: 'openai',
        confidence: 0.9, // OpenAI Whisper is generally high confidence
      }
    }

    // Verbose JSON response
    const verboseResponse = response as any
    return {
      text: verboseResponse.text || '',
      language: verboseResponse.language,
      duration: verboseResponse.duration,
      segments: verboseResponse.segments?.map((seg: any) => ({
        start: seg.start,
        end: seg.end,
        text: seg.text,
      })),
      confidence: 0.9,
      provider: 'openai',
    }
  }

  /**
   * Transcribe using local Whisper (requires local Whisper installation)
   */
  private async transcribeWithLocalWhisper(
    audioBuffer: Buffer,
    mimeType: string,
    options: {
      language?: string
      prompt?: string
    }
  ): Promise<AudioTranscriptionResult> {
    // This would require a local Whisper service or Python subprocess
    // For now, we'll throw an error indicating it needs to be implemented
    // In production, you could:
    // 1. Use a local Whisper HTTP service
    // 2. Call Python subprocess with whisper CLI
    // 3. Use a Docker container with Whisper

    throw new Error('Local Whisper transcription not yet implemented. Use OpenAI Whisper API or implement local Whisper service.')
  }

  /**
   * Extract searchable text from audio
   * Returns transcription text for indexing
   */
  async extractSearchableText(
    audioBuffer: Buffer,
    mimeType: string = 'audio/mpeg'
  ): Promise<string> {
    try {
      const result = await this.transcribe(audioBuffer, mimeType)
      return result.text
    } catch (error: any) {
      console.error('[AudioProcessor] Error extracting searchable text:', error)
      return ''
    }
  }

  /**
   * Validate audio file
   */
  static validateAudio(file: { size: number; type: string }): { valid: boolean; error?: string } {
    const maxSize = 25 * 1024 * 1024 // 25MB (OpenAI Whisper limit)
    const allowedTypes = [
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/webm',
      'audio/m4a',
      'audio/ogg',
      'audio/flac',
    ]

    if (file.size > maxSize) {
      return { valid: false, error: 'Audio size exceeds 25MB limit' }
    }

    if (!allowedTypes.includes(file.type)) {
      return { valid: false, error: `Unsupported audio type: ${file.type}` }
    }

    return { valid: true }
  }

  /**
   * Get audio duration (if available from metadata)
   */
  async getAudioDuration(audioBuffer: Buffer, mimeType: string): Promise<number | null> {
    // This would require audio metadata parsing
    // For now, return null (duration will be available from transcription response)
    return null
  }
}
