/**
 * Grounded Generator - Main Generation Engine
 * Orchestrates prompt contract, model routing, validation, and safety checks
 */

import { GroundedAnswer, GenerationInput, ModelConfig } from './types'
import { BuiltContext } from '../context/types'
import { NormalizedQuery } from '../types'
import { PromptContractBuilder } from './PromptContract'
import { ContextFormatter } from './ContextFormatter'
import { OutputValidator } from './OutputValidator'
import { ModelRouter } from './ModelRouter'
import { HallucinationGuard } from './HallucinationGuard'
import { RetryHandler } from './RetryHandler'
import { PromptContract } from './PromptContract'
import { ModelFallback } from '../fallback/ModelFallback'

export class GroundedGenerator {
  private promptBuilder: PromptContractBuilder
  private contextFormatter: ContextFormatter
  private validator: OutputValidator
  private modelRouter: ModelRouter
  private guard: HallucinationGuard
  private retryHandler: RetryHandler
  private modelFallback: ModelFallback

  constructor() {
    this.promptBuilder = new PromptContractBuilder()
    this.contextFormatter = new ContextFormatter()
    this.validator = new OutputValidator()
    this.modelRouter = new ModelRouter()
    this.guard = new HallucinationGuard()
    this.retryHandler = new RetryHandler()
    this.modelFallback = new ModelFallback()
  }

  /**
   * Generate grounded answer from context
   */
  async generate(
    question: string,
    context: BuiltContext,
    normalizedQuery: NormalizedQuery
  ): Promise<GroundedAnswer> {
    // Safety check: No context = try fallback
    const contextCheck = this.guard.checkContext(context)
    if (!contextCheck.safe) {
      console.log(`[GroundedGenerator] Context check failed: ${contextCheck.reason}`)
      
      // If fallback is allowed, use LLM knowledge
      if (contextCheck.fallbackAllowed && contextCheck.action === 'fallback') {
        console.log('[GroundedGenerator] Using LLM fallback due to insufficient context')
        return await this.generateWithLLMFallback(question, normalizedQuery)
      }
      
      return this.guard.getSafeDefaultAnswer()
    }

    // Format context for LLM input
    const input = this.contextFormatter.format(
      context,
      question,
      normalizedQuery.queryType
    )

    // Select model
    let modelConfig: ModelConfig
    try {
      modelConfig = this.modelRouter.selectModel(input, normalizedQuery)
    } catch (error: any) {
      console.error('[GroundedGenerator] No models available:', error.message)
      return this.guard.getSafeDefaultAnswer()
    }

    // Build prompt contract
    const promptContract = this.promptBuilder.build(input, {
      temperature: modelConfig.temperature,
      maxTokens: modelConfig.maxTokens,
    })

    // Generate with retry and fallback
    const answer = await this.generateWithRetry(
      promptContract,
      modelConfig,
      input,
      context
    )

    // Final validation
    const validation = this.guard.validateAnswer(answer, input, context)
    if (!validation.safe && validation.action === 'reject') {
      console.warn(`[GroundedGenerator] Answer rejected: ${validation.reason}`)
      return this.guard.getSafeDefaultAnswer()
    }

    if (validation.action === 'flag') {
      console.warn(`[GroundedGenerator] Answer flagged: ${validation.reason}`)
      // Still return answer, but log warning
    }

    return answer
  }

  /**
   * Generate with retry and fallback logic
   */
  private async generateWithRetry(
    promptContract: PromptContract,
    modelConfig: ModelConfig,
    input: GenerationInput,
    context: BuiltContext
  ): Promise<GroundedAnswer> {
    // Get fallback chain
    const fallbackChain = this.modelFallback.getFallbackChain(modelConfig.model)

    // Execute with fallback
    try {
      return await this.modelFallback.executeWithFallback(fallbackChain, async (model) => {
        // Use retry handler for prompt fallback
        const fallbackPrompt = this.promptBuilder.buildFallback(input)
        return await this.retryHandler.executeWithPromptFallback(
          promptContract,
          fallbackPrompt,
          async (prompt) => {
            return await this.callModel(model, prompt, input)
          }
        )
      })
    } catch (error: any) {
      console.error('[GroundedGenerator] All generation attempts failed:', error)
      return this.guard.getSafeDefaultAnswer()
    }
  }

  /**
   * Call LLM model
   */
  private async callModel(
    model: ModelConfig,
    prompt: PromptContract,
    input: GenerationInput
  ): Promise<GroundedAnswer> {
    let rawOutput: string

    if (model.provider === 'openai') {
      rawOutput = await this.callOpenAI(model, prompt)
    } else if (model.provider === 'google') {
      rawOutput = await this.callGemini(model, prompt)
    } else {
      throw new Error(`Unsupported model provider: ${model.provider}`)
    }

    // Validate output
    const validation = this.validator.validate(rawOutput, input)
    if (!validation.valid || !validation.parsed) {
      throw new Error(`Output validation failed: ${validation.error}`)
    }

    // Add metadata
    validation.parsed.metadata = {
      modelUsed: model.name,
    }

    return validation.parsed
  }

  /**
   * Call OpenAI API
   */
  private async callOpenAI(model: ModelConfig, prompt: PromptContract): Promise<string> {
    const OpenAI = (await import('openai')).default
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

    const response = await openai.chat.completions.create({
      model: model.model,
      messages: [
        { role: 'system', content: prompt.systemPrompt },
        { role: 'user', content: prompt.userPrompt },
      ],
      temperature: prompt.temperature,
      max_tokens: prompt.maxTokens,
      response_format: model.supportsStructuredOutput
        ? { type: 'json_object' }
        : undefined,
    })

    return response.choices[0]?.message?.content || ''
  }

  /**
   * Call Gemini API
   */
  private async callGemini(model: ModelConfig, prompt: PromptContract): Promise<string> {
    const { GoogleGenerativeAI } = await import('@google/generative-ai')
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)

    const geminiModel = genAI.getGenerativeModel({
      model: model.model,
      generationConfig: {
        temperature: prompt.temperature,
        maxOutputTokens: prompt.maxTokens,
      },
    })

    const fullPrompt = `${prompt.systemPrompt}\n\n${prompt.userPrompt}`
    const result = await geminiModel.generateContent(fullPrompt)
    const response = await result.response

    return response.text()
  }

  /**
   * Generate answer using LLM knowledge when retrieval fails (Perplexity-like fallback)
   */
  private async generateWithLLMFallback(
    question: string,
    normalizedQuery: NormalizedQuery
  ): Promise<GroundedAnswer> {
    try {
      // Select model for fallback
      const modelConfig = this.modelRouter.selectModel(
        {
          question,
          context: [], // Empty context for fallback
          queryType: normalizedQuery.queryType,
        },
        normalizedQuery
      )

      // Build fallback prompt that uses LLM knowledge with transparency
      const fallbackPrompt = `You are a helpful AI assistant. Answer the following question based on your training data.

IMPORTANT TRANSPARENCY REQUIREMENTS:
1. Start your answer with: "⚠️ **Limited Sources** - This answer uses AI knowledge. For verified sources, configure web search APIs."
2. Provide a helpful, accurate answer based on your training data
3. Be transparent about limitations (e.g., "This information is based on training data up to [your knowledge cutoff date]")
4. If the question is about recent events or requires current data, clearly state that you cannot access real-time information

Question: ${question}

Provide a comprehensive answer with the transparency notice at the beginning.`

      // Create a simple prompt contract for fallback
      const fallbackPromptContract: PromptContract = {
        systemPrompt: 'You are a helpful AI assistant that provides accurate, transparent answers.',
        userPrompt: fallbackPrompt,
        temperature: 0.7,
        maxTokens: 1500,
      }

      let rawOutput: string
      if (modelConfig.provider === 'openai') {
        rawOutput = await this.callOpenAI(modelConfig, fallbackPromptContract)
      } else if (modelConfig.provider === 'google') {
        rawOutput = await this.callGemini(modelConfig, fallbackPromptContract)
      } else {
        // Fallback to default answer if model not supported
        return this.guard.getFallbackAnswer()
      }

      // Parse and format the answer (handle both JSON and plain text)
      let answer: GroundedAnswer
      
      // Try to parse as JSON first (in case model returns structured output)
      try {
        const parsed = JSON.parse(rawOutput)
        if (parsed.answer) {
          answer = {
            answer: parsed.answer,
            citations: parsed.citations || [],
            confidence: parsed.confidence ?? 0.65,
            followups: parsed.followups || [],
            metadata: {
              modelUsed: modelConfig.name,
              fallbackUsed: true,
              fallbackReason: 'No retrieved sources available',
            },
          }
        } else {
          throw new Error('Invalid JSON structure')
        }
      } catch {
        // If not JSON, treat as plain text answer
        answer = {
          answer: rawOutput.trim(),
          citations: [],
          confidence: 0.65, // Medium confidence for LLM fallback
          followups: [],
          metadata: {
            modelUsed: modelConfig.name,
            fallbackUsed: true,
            fallbackReason: 'No retrieved sources available',
          },
        }
      }

      console.log('[GroundedGenerator] Generated fallback answer using LLM knowledge')
      return answer
    } catch (error: any) {
      console.error('[GroundedGenerator] LLM fallback failed:', error)
      // Return fallback answer as last resort
      return this.guard.getFallbackAnswer()
    }
  }
}
