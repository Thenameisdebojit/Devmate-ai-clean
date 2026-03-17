/**
 * vLLM Client
 * Client for self-hosted vLLM inference server
 * Supports both generation and streaming
 */

export interface VLLMGenerationOptions {
  temperature?: number
  maxTokens?: number
  topP?: number
  topK?: number
  stop?: string[]
}

export interface VLLMStreamOptions extends VLLMGenerationOptions {
  stream: true
}

export class VLLMClient {
  private baseUrl: string
  private model: string
  private timeout: number
  private healthCheckInterval: number = 30000 // 30 seconds
  private lastHealthCheck: number = 0
  private isHealthy: boolean = false

  constructor() {
    this.baseUrl = process.env.VLLM_URL || 'http://localhost:8000'
    this.model = process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct'
    this.timeout = parseInt(process.env.VLLM_TIMEOUT || '30000')
  }

  /**
   * Check if vLLM is enabled
   */
  static isEnabled(): boolean {
    return process.env.VLLM_ENABLED === 'true' && !!process.env.VLLM_URL
  }

  /**
   * Health check for vLLM service
   */
  async healthCheck(): Promise<boolean> {
    const now = Date.now()
    
    // Cache health check for 30 seconds
    if (now - this.lastHealthCheck < this.healthCheckInterval && this.isHealthy) {
      return this.isHealthy
    }

    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 5000) // 5 second timeout for health check

      const response = await fetch(`${this.baseUrl}/health`, {
        method: 'GET',
        signal: controller.signal,
      })

      clearTimeout(timeoutId)
      this.isHealthy = response.ok
      this.lastHealthCheck = now
      return this.isHealthy
    } catch (error) {
      console.warn('[VLLMClient] Health check failed:', error)
      this.isHealthy = false
      this.lastHealthCheck = now
      return false
    }
  }

  /**
   * Generate text using vLLM
   */
  async generate(
    prompt: string,
    options: VLLMGenerationOptions = {}
  ): Promise<string> {
    if (!VLLMClient.isEnabled()) {
      throw new Error('vLLM is not enabled. Set VLLM_ENABLED=true and VLLM_URL')
    }

    // Check health first
    const healthy = await this.healthCheck()
    if (!healthy) {
      throw new Error('vLLM service is not healthy')
    }

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), this.timeout)

    try {
      const response = await fetch(`${this.baseUrl}/v1/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          prompt,
          temperature: options.temperature ?? 0.2,
          max_tokens: options.maxTokens ?? 2000,
          top_p: options.topP ?? 0.9,
          top_k: options.topK ?? 50,
          stop: options.stop || [],
        }),
        signal: controller.signal,
      })

      clearTimeout(timeoutId)

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`vLLM API error: ${response.status} ${errorText}`)
      }

      const data = await response.json()
      const text = data.choices?.[0]?.text || data.text || ''

      if (!text || text.trim().length === 0) {
        throw new Error('Empty response from vLLM')
      }

      return text.trim()
    } catch (error: any) {
      clearTimeout(timeoutId)
      if (error.name === 'AbortError') {
        throw new Error('vLLM request timeout')
      }
      throw error
    }
  }

  /**
   * Stream text generation using vLLM
   */
  async* stream(
    prompt: string,
    options: VLLMStreamOptions = { stream: true }
  ): AsyncGenerator<string, void, unknown> {
    if (!VLLMClient.isEnabled()) {
      throw new Error('vLLM is not enabled. Set VLLM_ENABLED=true and VLLM_URL')
    }

    // Check health first
    const healthy = await this.healthCheck()
    if (!healthy) {
      throw new Error('vLLM service is not healthy')
    }

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), this.timeout)

    try {
      const response = await fetch(`${this.baseUrl}/v1/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          prompt,
          temperature: options.temperature ?? 0.2,
          max_tokens: options.maxTokens ?? 2000,
          top_p: options.topP ?? 0.9,
          top_k: options.topK ?? 50,
          stop: options.stop || [],
          stream: true,
        }),
        signal: controller.signal,
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`vLLM API error: ${response.status} ${errorText}`)
      }

      const reader = response.body?.getReader()
      if (!reader) {
        throw new Error('No response body reader available')
      }

      const decoder = new TextDecoder()
      let buffer = ''

      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() || '' // Keep incomplete line in buffer

          for (const line of lines) {
            if (line.trim() === '' || line.startsWith('data: [DONE]')) {
              continue
            }

            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6))
                const token = data.choices?.[0]?.text || data.text || ''
                if (token) {
                  yield token
                }
              } catch (parseError) {
                // Skip malformed JSON
                console.warn('[VLLMClient] Failed to parse stream chunk:', line)
              }
            }
          }
        }

        // Process remaining buffer
        if (buffer.trim()) {
          if (buffer.startsWith('data: ')) {
            try {
              const data = JSON.parse(buffer.slice(6))
              const token = data.choices?.[0]?.text || data.text || ''
              if (token) {
                yield token
              }
            } catch {
              // Ignore parse errors for final chunk
            }
          }
        }
      } finally {
        reader.releaseLock()
        clearTimeout(timeoutId)
      }
    } catch (error: any) {
      clearTimeout(timeoutId)
      if (error.name === 'AbortError') {
        throw new Error('vLLM stream timeout')
      }
      throw error
    }
  }
}

// Singleton instance
let vllmClientInstance: VLLMClient | null = null

export function getVLLMClient(): VLLMClient {
  if (!vllmClientInstance) {
    vllmClientInstance = new VLLMClient()
  }
  return vllmClientInstance
}
