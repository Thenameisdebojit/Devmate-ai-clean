/**
 * Token Streamer
 * Provides unified token-by-token streaming interface for all LLM providers
 */

import { ModelConfig } from '../generation/types'
import { getVLLMClient } from '../inference/VLLMClient'
import { CitationReference } from '../generation/types'

export interface TokenEvent {
  token: string
  citation?: CitationReference
  done: boolean
}

export class TokenStreamer {
  /**
   * Stream generation tokens from any model
   */
  async* streamGeneration(
    prompt: string,
    model: ModelConfig
  ): AsyncGenerator<TokenEvent, void, unknown> {
    if (model.provider === 'vllm') {
      yield* this.streamVLLM(prompt, model)
    } else if (model.provider === 'openai') {
      yield* this.streamOpenAI(prompt, model)
    } else if (model.provider === 'google') {
      yield* this.streamGemini(prompt, model)
    } else {
      throw new Error(`Unsupported model provider for streaming: ${model.provider}`)
    }
  }

  /**
   * Stream from vLLM
   */
  private async* streamVLLM(
    prompt: string,
    model: ModelConfig
  ): AsyncGenerator<TokenEvent, void, unknown> {
    const vllmClient = getVLLMClient()

    try {
      for await (const token of vllmClient.stream(prompt, {
        stream: true,
        temperature: model.temperature,
        maxTokens: model.maxTokens,
      })) {
        yield {
          token,
          done: false,
        }
      }
      yield { token: '', done: true }
    } catch (error: any) {
      console.error('[TokenStreamer] vLLM streaming error:', error)
      throw error
    }
  }

  /**
   * Stream from OpenAI
   */
  private async* streamOpenAI(
    prompt: string,
    model: ModelConfig
  ): AsyncGenerator<TokenEvent, void, unknown> {
    const OpenAI = (await import('openai')).default

    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY is not set')
    }

    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

    try {
      const stream = await openai.chat.completions.create({
        model: model.model,
        messages: [
          { role: 'system', content: 'You are a helpful AI assistant.' },
          { role: 'user', content: prompt },
        ],
        temperature: model.temperature,
        max_tokens: model.maxTokens,
        stream: true,
      })

      for await (const chunk of stream) {
        const token = chunk.choices[0]?.delta?.content || ''
        if (token) {
          yield {
            token,
            done: false,
          }
        }
      }
      yield { token: '', done: true }
    } catch (error: any) {
      console.error('[TokenStreamer] OpenAI streaming error:', error)
      throw error
    }
  }

  /**
   * Stream from Gemini
   */
  private async* streamGemini(
    prompt: string,
    model: ModelConfig
  ): AsyncGenerator<TokenEvent, void, unknown> {
    const { GoogleGenerativeAI } = await import('@google/generative-ai')

    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY is not set')
    }

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
    const geminiModel = genAI.getGenerativeModel({
      model: model.model,
      generationConfig: {
        temperature: model.temperature,
        maxOutputTokens: model.maxTokens,
      },
    })

    try {
      const result = await geminiModel.generateContentStream(prompt)
      
      for await (const chunk of result.stream) {
        const text = chunk.text()
        if (text) {
          // Gemini may return multiple tokens at once, split them
          for (const char of text) {
            yield {
              token: char,
              done: false,
            }
          }
        }
      }
      yield { token: '', done: true }
    } catch (error: any) {
      console.error('[TokenStreamer] Gemini streaming error:', error)
      throw error
    }
  }
}
