/**
 * Retry Handler
 * Handles retries with exponential backoff and fallback strategies
 */

import { ModelConfig } from './types'
import { PromptContract } from './PromptContract'

export interface RetryOptions {
  maxRetries?: number
  initialDelay?: number
  maxDelay?: number
  backoffMultiplier?: number
}

export class RetryHandler {
  private defaultOptions: Required<RetryOptions> = {
    maxRetries: 3,
    initialDelay: 1000, // 1 second
    maxDelay: 10000, // 10 seconds
    backoffMultiplier: 2,
  }

  /**
   * Execute with retry logic
   */
  async execute<T>(
    fn: () => Promise<T>,
    options: RetryOptions = {}
  ): Promise<T> {
    const opts = { ...this.defaultOptions, ...options }
    let lastError: Error | null = null

    for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
      try {
        const result = await fn()
        if (attempt > 0) {
          console.log('[RetryHandler]', JSON.stringify({
            stage: 'retry_success',
            attempt: attempt + 1,
            maxRetries: opts.maxRetries,
            timestamp: Date.now()
          }))
        }
        return result
      } catch (error: any) {
        lastError = error

        // Don't retry on last attempt
        if (attempt === opts.maxRetries) {
          console.log('[RetryHandler]', JSON.stringify({
            stage: 'retry_exhausted',
            attempt: attempt + 1,
            maxRetries: opts.maxRetries,
            error: error.message,
            timestamp: Date.now()
          }))
          break
        }

        // Calculate delay with exponential backoff
        const delay = Math.min(
          opts.initialDelay * Math.pow(opts.backoffMultiplier, attempt),
          opts.maxDelay
        )

        console.log('[RetryHandler]', JSON.stringify({
          stage: 'retry_attempt',
          attempt: attempt + 1,
          maxRetries: opts.maxRetries,
          delay,
          error: error.message,
          timestamp: Date.now()
        }))

        await this.sleep(delay)
      }
    }

    throw lastError || new Error('Retry failed')
  }

  /**
   * Execute with fallback function
   */
  async executeWithFallback<T>(
    primary: () => Promise<T>,
    fallback: () => Promise<T>,
    options: RetryOptions = {}
  ): Promise<T> {
    try {
      return await this.execute(primary, options)
    } catch (error: any) {
      console.log('[RetryHandler] Primary failed, using fallback:', error.message)
      return await fallback()
    }
  }

  /**
   * Execute with model fallback
   */
  async executeWithModelFallback<T>(
    primaryModel: ModelConfig,
    fallbackModel: ModelConfig | null,
    fn: (model: ModelConfig) => Promise<T>,
    options: RetryOptions = {}
  ): Promise<T> {
    try {
      return await this.execute(() => fn(primaryModel), options)
    } catch (error: any) {
      if (fallbackModel) {
        console.log(
          `[RetryHandler] Model ${primaryModel.name} failed, trying ${fallbackModel.name}...`
        )
        return await this.execute(() => fn(fallbackModel), { maxRetries: 2 })
      }
      throw error
    }
  }

  /**
   * Execute with prompt fallback
   */
  async executeWithPromptFallback<T>(
    primaryPrompt: PromptContract,
    fallbackPrompt: PromptContract,
    fn: (prompt: PromptContract) => Promise<T>,
    options: RetryOptions = {}
  ): Promise<T> {
    try {
      return await this.execute(() => fn(primaryPrompt), options)
    } catch (error: any) {
      console.log('[RetryHandler] Primary prompt failed, using fallback prompt...')
      return await this.execute(() => fn(fallbackPrompt), { maxRetries: 2 })
    }
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }
}
