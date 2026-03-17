/**
 * vLLM Integration Tests
 */

import { VLLMClient, getVLLMClient } from '@/lib/kre/inference/VLLMClient'
import { getModelHealthMonitor } from '@/lib/kre/inference/ModelHealthMonitor'

describe('vLLM Integration Tests', () => {
  describe('VLLM Client', () => {
    test('should check if vLLM is enabled', () => {
      const enabled = VLLMClient.isEnabled()
      expect(typeof enabled).toBe('boolean')
    })

    test('should perform health check', async () => {
      if (VLLMClient.isEnabled()) {
        const vllmClient = getVLLMClient()
        const isHealthy = await vllmClient.healthCheck()
        expect(typeof isHealthy).toBe('boolean')
      } else {
        console.log('vLLM not enabled, skipping health check')
      }
    }, 10000)

    test('should generate text if vLLM is enabled', async () => {
      if (VLLMClient.isEnabled()) {
        const vllmClient = getVLLMClient()
        const text = await vllmClient.generate('What is AI?', {
          temperature: 0.2,
          maxTokens: 50,
        })
        expect(text).toBeDefined()
        expect(text.length).toBeGreaterThan(0)
      } else {
        console.log('vLLM not enabled, skipping generation test')
      }
    }, 30000)

    test('should stream tokens if vLLM is enabled', async () => {
      if (VLLMClient.isEnabled()) {
        const vllmClient = getVLLMClient()
        const tokens: string[] = []
        
        for await (const token of vllmClient.stream('What is AI?', { stream: true })) {
          tokens.push(token)
          if (tokens.length > 10) break // Limit for testing
        }
        
        expect(tokens.length).toBeGreaterThan(0)
      } else {
        console.log('vLLM not enabled, skipping streaming test')
      }
    }, 30000)
  })

  describe('Model Health Monitor', () => {
    test('should check health of models', async () => {
      const monitor = getModelHealthMonitor()
      const health = await monitor.checkHealth('test-model', 'openai')
      expect(health).toBeDefined()
      expect(health.healthy).toBeDefined()
    })

    test('should check all model health', async () => {
      const monitor = getModelHealthMonitor()
      const allHealth = await monitor.checkAllHealth()
      expect(Array.isArray(allHealth)).toBe(true)
    })
  })
})
