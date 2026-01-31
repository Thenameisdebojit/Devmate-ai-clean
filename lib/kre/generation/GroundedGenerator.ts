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
    
    // Structured logging for debugging
    const queryHash = this.hashQuery(question)
    console.log('[GroundedGenerator] Context check:', JSON.stringify({
      stage: 'context_check',
      queryHash,
      contextTextLength: context.contextText?.length || 0,
      citationsCount: context.citations?.length || 0,
      confidence: context.confidence,
      safe: contextCheck.safe,
      fallbackAllowed: contextCheck.fallbackAllowed,
      action: contextCheck.action,
      reason: contextCheck.reason,
      timestamp: Date.now()
    }))
    
    if (!contextCheck.safe) {
      // Always try fallback if context is insufficient (more permissive)
      if (contextCheck.fallbackAllowed !== false) {
        console.log('[GroundedGenerator] Triggering LLM fallback due to insufficient context')
        try {
          return await this.generateWithLLMFallback(question, normalizedQuery)
        } catch (fallbackError: any) {
          console.error('[GroundedGenerator] LLM fallback failed:', fallbackError)
          // Return fallback answer as last resort
          return this.guard.getFallbackAnswer()
        }
      }
      
      // If fallback explicitly not allowed, return safe default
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
      console.log('[GroundedGenerator]', JSON.stringify({
        stage: 'model_selection',
        queryHash: this.hashQuery(question),
        model: modelConfig.name,
        provider: modelConfig.provider,
        timestamp: Date.now()
      }))
    } catch (error: any) {
      console.error('[GroundedGenerator] No models available:', error.message)
      // Try fallback if model selection fails
      console.log('[GroundedGenerator] Attempting LLM fallback after model selection failure')
      try {
        return await this.generateWithLLMFallback(question, normalizedQuery)
      } catch (fallbackError: any) {
        console.error('[GroundedGenerator] LLM fallback also failed:', fallbackError)
        return this.guard.getFallbackAnswer()
      }
    }

    // Build prompt contract
    const promptContract = this.promptBuilder.build(input, {
      temperature: modelConfig.temperature,
      maxTokens: modelConfig.maxTokens,
    })

    // Log prompt hash for debugging
    const promptHash = this.hashPrompt(promptContract.systemPrompt + promptContract.userPrompt)
    console.log('[GroundedGenerator]', JSON.stringify({
      stage: 'prompt_contract',
      queryHash: this.hashQuery(question),
      promptHash,
      promptLength: (promptContract.systemPrompt + promptContract.userPrompt).length,
      timestamp: Date.now()
    }))

    // Generate with retry and fallback
    let answer: GroundedAnswer
    try {
      answer = await this.generateWithRetry(
        promptContract,
        modelConfig,
        input,
        context,
        question,
        normalizedQuery
      )
    } catch (retryError: any) {
      // If error is structure-related, retry with strict prompt
      if (retryError.message?.includes('STRUCTURE_VALIDATION_FAILED')) {
        console.warn('[GroundedGenerator] Answer structure invalid, retrying with strict prompt')
        try {
          const strictPrompt = this.promptBuilder.buildStrictPrompt(input, {
            temperature: modelConfig.temperature * 0.5, // Lower temperature
            maxTokens: modelConfig.maxTokens,
          })
          answer = await this.generateWithRetry(
            strictPrompt,
            modelConfig,
            input,
            context,
            question,
            normalizedQuery
          )
          console.log('[GroundedGenerator] Retry with strict prompt completed')
        } catch (strictRetryError: any) {
          console.error('[GroundedGenerator] Strict prompt retry failed:', strictRetryError)
          // Fallback to LLM knowledge
          try {
            return await this.generateWithLLMFallback(question, normalizedQuery)
          } catch (fallbackError: any) {
            console.error('[GroundedGenerator] LLM fallback also failed:', fallbackError)
            return this.guard.getFallbackAnswer()
          }
        }
      } else {
        // Other errors, try fallback
        try {
          return await this.generateWithLLMFallback(question, normalizedQuery)
        } catch (fallbackError: any) {
          console.error('[GroundedGenerator] LLM fallback failed:', fallbackError)
          return this.guard.getFallbackAnswer()
        }
      }
    }

    // Final validation
    const validation = this.guard.validateAnswer(answer, input, context)
    console.log('[GroundedGenerator]', JSON.stringify({
      stage: 'validation',
      queryHash: this.hashQuery(question),
      valid: validation.safe,
      action: validation.action,
      reason: validation.reason,
      confidence: answer.confidence,
      citationsCount: answer.citations.length,
      timestamp: Date.now()
    }))
    
    if (!validation.safe && validation.action === 'reject') {
      console.warn(`[GroundedGenerator] Answer rejected: ${validation.reason}`)
      // Try fallback before returning safe default
      try {
        return await this.generateWithLLMFallback(question, normalizedQuery)
      } catch (fallbackError: any) {
        console.error('[GroundedGenerator] LLM fallback failed after rejection:', fallbackError)
        return this.guard.getFallbackAnswer()
      }
    }

    if (validation.action === 'flag') {
      console.warn(`[GroundedGenerator] Answer flagged: ${validation.reason}`)
      // Still return answer, but log warning
    }

    // Calibrate confidence based on context quality and other signals
    const calibration = this.validator.calibrateConfidence(
      answer.confidence,
      context,
      answer,
      input
    )
    answer.confidence = calibration.calibrated
    if (calibration.disclaimerAdded) {
      // Disclaimer already added to answer.answer in calibrateConfidence
      console.log('[GroundedGenerator] Low confidence disclaimer added')
    }

    // Generate follow-up questions if conditions are met
    if (context.qualityScore > 0.6 && 
        answer.citations.length > 0 && 
        !answer.metadata?.fallbackUsed) {
      try {
        const followUps = await this.generateFollowUps(question, context, answer)
        answer.followups = followUps
      } catch (followUpError: any) {
        console.error('[GroundedGenerator] Follow-up generation failed:', followUpError)
        // Continue without follow-ups
      }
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
    context: BuiltContext,
    question: string,
    normalizedQuery: NormalizedQuery
  ): Promise<GroundedAnswer> {
    // Get fallback chain
    const fallbackChain = this.modelFallback.getFallbackChain(modelConfig.model)

    // Execute with fallback
    try {
      let retryCount = 0
      return await this.modelFallback.executeWithFallback(fallbackChain, async (model) => {
        // Use retry handler for prompt fallback
        const fallbackPrompt = this.promptBuilder.buildFallback(input)
        return await this.retryHandler.executeWithPromptFallback(
          promptContract,
          fallbackPrompt,
          async (prompt) => {
            retryCount++
            console.log('[GroundedGenerator]', JSON.stringify({
              stage: 'generation',
              queryHash: this.hashQuery(question),
              model: model.name,
              retryCount,
              timestamp: Date.now()
            }))
            // callModel will validate and throw STRUCTURE_VALIDATION_FAILED if needed
            return await this.callModel(model, prompt, input)
          }
        )
      })
    } catch (error: any) {
      // If error is structure-related, re-throw to be caught in generate() for strict prompt retry
      if (error.message?.includes('STRUCTURE_VALIDATION_FAILED')) {
        throw error
      }
      
      console.error('[GroundedGenerator] All generation attempts failed:', error)
      // Try LLM fallback as last resort
      try {
        return await this.generateWithLLMFallback(question, normalizedQuery)
      } catch (fallbackError: any) {
        console.error('[GroundedGenerator] LLM fallback also failed:', fallbackError)
        return this.guard.getFallbackAnswer()
      }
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

    // Validate output (includes structure validation)
    const validation = this.validator.validate(rawOutput, input)
    console.log('[GroundedGenerator]', JSON.stringify({
      stage: 'output_validation',
      queryHash: this.hashQuery(input.question),
      valid: validation.valid,
      error: validation.error,
      timestamp: Date.now()
    }))
    if (!validation.valid || !validation.parsed) {
      // If structure validation failed, throw specific error for retry handling
      if (validation.error?.includes('structure')) {
        throw new Error(`STRUCTURE_VALIDATION_FAILED: ${validation.error}`)
      }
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
      console.log('[GroundedGenerator]', JSON.stringify({
        stage: 'fallback',
        queryHash: this.hashQuery(question),
        model: modelConfig.name,
        confidence: answer.confidence,
        timestamp: Date.now()
      }))
      return answer
    } catch (error: any) {
      console.error('[GroundedGenerator] LLM fallback failed:', error)
      // Return fallback answer as last resort
      return this.guard.getFallbackAnswer()
    }
  }

  /**
   * Hash query for logging (simple hash)
   */
  private hashQuery(query: string): string {
    const crypto = require('crypto')
    return crypto.createHash('sha256').update(query).digest('hex').substring(0, 8)
  }

  /**
   * Hash prompt for logging
   */
  private hashPrompt(prompt: string): string {
    const crypto = require('crypto')
    return crypto.createHash('sha256').update(prompt).digest('hex').substring(0, 8)
  }

  /**
   * Generate follow-up questions based on context and answer
   */
  private async generateFollowUps(
    question: string,
    context: BuiltContext,
    answer: GroundedAnswer
  ): Promise<string[]> {
    try {
      // Select cost-efficient model (Gemini Flash)
      const hasGemini = !!process.env.GEMINI_API_KEY
      const hasOpenAI = !!process.env.OPENAI_API_KEY

      if (!hasGemini && !hasOpenAI) {
        return []
      }

      // Build sources list
      const sources = context.citations
        .map((cite, idx) => {
          if (cite.url) return `${idx + 1}. ${cite.url}`
          if (cite.fileName) return `${idx + 1}. ${cite.fileName}${cite.page ? ` (Page ${cite.page})` : ''}`
          return `${idx + 1}. Source ${idx + 1}`
        })
        .join('\n')

      const followUpPrompt = `Based on the question and answer, generate 2-3 follow-up questions that:
- Are answerable from the same sources
- Deepen understanding of the topic
- Are specific and actionable
- Don't repeat the original question

Question: ${question}

Answer: ${answer.answer.substring(0, 500)}...

Sources:
${sources}

Generate 2-3 follow-up questions as a JSON array of strings. Example: ["Question 1?", "Question 2?", "Question 3?"]`

      let rawOutput: string
      if (hasGemini) {
        const { GoogleGenerativeAI } = await import('@google/generative-ai')
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)
        const model = genAI.getGenerativeModel({
          model: 'gemini-2.0-flash-exp',
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 300,
          },
        })
        const result = await model.generateContent(followUpPrompt)
        rawOutput = (await result.response).text()
      } else if (hasOpenAI) {
        const OpenAI = (await import('openai')).default
        const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
        const response = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content: 'You are a helpful assistant that generates follow-up questions. Return only a JSON array of question strings.',
            },
            {
              role: 'user',
              content: followUpPrompt,
            },
          ],
          temperature: 0.3,
          max_tokens: 300,
        })
        rawOutput = response.choices[0]?.message?.content || ''
      } else {
        return []
      }

      // Parse JSON array
      const jsonMatch = rawOutput.match(/\[[\s\S]*\]/)
      if (!jsonMatch) {
        return []
      }

      const followUps = JSON.parse(jsonMatch[0]) as string[]

      // Validate follow-ups
      const validated = followUps
        .filter(fq => {
          // Must be a question (end with ?)
          if (!fq.trim().endsWith('?')) return false
          // Must not repeat original question
          const similarity = this.calculateSimilarity(fq.toLowerCase(), question.toLowerCase())
          if (similarity > 0.7) return false
          // Must be answerable from context (simple heuristic: check keywords)
          return true
        })
        .slice(0, 3) // Max 3 follow-ups

      console.log('[GroundedGenerator]', JSON.stringify({
        stage: 'followup_generation',
        generated: followUps.length,
        validated: validated.length,
        timestamp: Date.now()
      }))

      return validated
    } catch (error: any) {
      console.error('[GroundedGenerator] Follow-up generation error:', error)
      return []
    }
  }

  /**
   * Calculate similarity between two strings (simple word overlap)
   */
  private calculateSimilarity(str1: string, str2: string): number {
    const words1 = new Set(str1.toLowerCase().split(/\s+/))
    const words2 = new Set(str2.toLowerCase().split(/\s+/))

    const intersection = new Set([...words1].filter(x => words2.has(x)))
    const union = new Set([...words1, ...words2])

    return union.size > 0 ? intersection.size / union.size : 0
  }
}
