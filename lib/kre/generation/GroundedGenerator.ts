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

export class GroundedGenerator {
  private promptBuilder: PromptContractBuilder
  private contextFormatter: ContextFormatter
  private validator: OutputValidator
  private modelRouter: ModelRouter
  private guard: HallucinationGuard
  private retryHandler: RetryHandler

  constructor() {
    this.promptBuilder = new PromptContractBuilder()
    this.contextFormatter = new ContextFormatter()
    this.validator = new OutputValidator()
    this.modelRouter = new ModelRouter()
    this.guard = new HallucinationGuard()
    this.retryHandler = new RetryHandler()
  }

  /**
   * Generate grounded answer from context
   */
  async generate(
    question: string,
    context: BuiltContext,
    normalizedQuery: NormalizedQuery
  ): Promise<GroundedAnswer> {
    // Safety check: No context = return "not found"
    const contextCheck = this.guard.checkContext(context)
    if (!contextCheck.safe) {
      console.log(`[GroundedGenerator] Context check failed: ${contextCheck.reason}`)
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
    // Get fallback model
    const fallbackModel = this.modelRouter.getFallbackModel(modelConfig)
    const fallbackPrompt = this.promptBuilder.buildFallback(input)

    // Try with primary model and prompt
    try {
      return await this.retryHandler.executeWithModelFallback(
        modelConfig,
        fallbackModel,
        async (model) => {
          return await this.retryHandler.executeWithPromptFallback(
            promptContract,
            fallbackPrompt,
            async (prompt) => {
              return await this.callModel(model, prompt, input)
            }
          )
        }
      )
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
}
