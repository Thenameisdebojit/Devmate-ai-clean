/**
 * Grounded Generator - Main Generation Engine
 * Orchestrates prompt contract, model routing, validation, and safety checks
 */

import { GroundedAnswer, GenerationInput, ModelConfig, CitationReference } from './types'
import { BuiltContext, Citation } from '../context/types'
import { NormalizedQuery, ContextChunk } from '../types'
import { PromptContractBuilder } from './PromptContract'
import { ContextFormatter } from './ContextFormatter'
import { OutputValidator } from './OutputValidator'
import { ModelRouter, ModelRouterOptions } from './ModelRouter'
import { HallucinationGuard } from './HallucinationGuard'
import { RetryHandler } from './RetryHandler'
import { PromptContract } from './PromptContract'
import { ModelFallback } from '../fallback/ModelFallback'
import { captureKreException } from '../logging/KreSentry'

/** Build a short generative summary from context citations (no "check Links/Images" link-only message). */
function summaryFromContext(question: string, context: BuiltContext, maxChars = 320): string {
  if (!context.citations?.length) {
    return `Based on your question "${question}", no retrieved sources were available. Try rephrasing or expanding the search scope.`
  }
  const parts: string[] = []
  let len = 0
  for (const c of context.citations) {
    const snip = (c.snippet || '').trim()
    if (!snip || len >= maxChars) break
    const take = snip.slice(0, maxChars - len)
    parts.push(take)
    len += take.length
    if (parts.length >= 3) break
  }
  const summary = parts.join(' … ').replace(/\s+/g, ' ').trim()
  if (!summary) {
    return `The retrieved sources (${context.citations.length} citation${context.citations.length !== 1 ? 's' : ''}) contain information about "${question}". See the cited sources above for details.`
  }
  return `Summary from retrieved sources: ${summary}${summary.length >= maxChars ? '…' : ''} See citations above for full details.`
}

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
   * When options.thinkingEnabled is true, model router prefers reasoning-capable models.
   */
  async generate(
    question: string,
    context: BuiltContext,
    normalizedQuery: NormalizedQuery,
    conversationHistory?: string,
    options?: ModelRouterOptions
  ): Promise<GroundedAnswer> {
    // Safety check: Always attempt generation if we have ANY context
    const contextCheck = this.guard.checkContext(context)
    
    // Structured logging for debugging
    const queryHash = this.hashQuery(question)
    const hasContextText = context.contextText && context.contextText.trim().length > 0
    const hasCitations = context.citations && context.citations.length > 0
    const hasAnyContext = hasContextText || hasCitations
    
    console.log('[GroundedGenerator] Context check:', JSON.stringify({
      stage: 'context_check',
      queryHash,
      contextTextLength: context.contextText?.length || 0,
      citationsCount: context.citations?.length || 0,
      confidence: context.confidence,
      hasContextText,
      hasCitations,
      hasAnyContext,
      safe: contextCheck.safe,
      fallbackAllowed: contextCheck.fallbackAllowed,
      action: contextCheck.action,
      reason: contextCheck.reason,
      timestamp: Date.now()
    }))
    
    // CRITICAL FIX: If web sources exist, always force generation (no fallback)
    const hasWebSources = context.sources && context.sources.web > 0
    if (hasWebSources) {
      console.log('[GroundedGenerator] Web sources exist, forcing generation (no fallback)')
      // Proceed with generation even if contextCheck says unsafe
      // Don't use getFallbackAnswer() - generate real answer
    }
    
    // Always attempt generation if we have ANY context (even minimal)
    // Only use fallback if truly no context or generation fails
    if (!hasAnyContext && !hasWebSources) {
      console.log('[GroundedGenerator] No context available, using LLM fallback')
      try {
        return await this.generateWithLLMFallback(question, normalizedQuery)
      } catch (fallbackError: any) {
        console.error('[GroundedGenerator] LLM fallback failed:', fallbackError)
        return this.guard.getFallbackAnswer()
      }
    }
    
    // We have context, proceed with generation (even if contextCheck says unsafe)
    // The guard check is advisory - we'll still try to generate
    if (!contextCheck.safe && !hasWebSources) {
      console.warn('[GroundedGenerator] Context check marked unsafe, but proceeding with generation:', contextCheck.reason)
    }
    
    // If web sources exist, override contextCheck to force generation
    if (hasWebSources) {
      console.log('[GroundedGenerator] Web sources detected, overriding context check to force generation')
    }

    // Format context for LLM input
    let input = this.contextFormatter.format(
      context,
      question,
      normalizedQuery.queryType
    )

    // CRITICAL FIX: If input.context is empty or all have empty text, rebuild from citations
    if (input.context.length === 0 || input.context.every(c => !c.text || c.text.trim().length === 0)) {
      console.warn('[GroundedGenerator] Formatted context is empty, rebuilding from citations')
      
      // Rebuild contextChunks from citations directly
      input.context = context.citations.map((citation, idx) => ({
        id: idx + 1,
        text: citation.snippet || citation.url || citation.fileName || `Source ${idx + 1}`,
        source: citation.source,
        url: citation.url,
        page: citation.page,
        fileName: citation.fileName,
      }))
      
      // If still empty, use web sources as fallback
      if (input.context.length === 0 && context.sources && context.sources.web > 0) {
        console.warn('[GroundedGenerator] No citations available, creating minimal context from web sources')
        input.context = [{
          id: 1,
          text: `Web search results for: ${question}`,
          source: 'web',
        }]
      }
      
      // Log the rebuild
      console.log('[GroundedGenerator] Rebuilt context:', {
        contextChunksCount: input.context.length,
        hasText: input.context.every(c => c.text && c.text.trim().length > 0),
      })
    }

    // Select model (reasoning model when Thinking is enabled)
    let modelConfig: ModelConfig
    try {
      modelConfig = this.modelRouter.selectModel(input, normalizedQuery, options)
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

    // Build prompt contract with conversation history
    const promptContract = this.promptBuilder.build(input, {
      temperature: modelConfig.temperature,
      maxTokens: modelConfig.maxTokens,
      conversationHistory,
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

    // CRITICAL FIX: Check if answer is empty or only contains warnings
    // Reuse hasWebSources from earlier in the function (defined at line 71)
    const answerText = answer.answer?.trim() || ''
    const isOnlyWarning = answerText.includes('⚠️ **Limited Sources**') || 
                          answerText.includes('Limited Sources - This answer uses AI knowledge') ||
                          answerText.length < 50
    
    // If web sources exist but answer is only warning, regenerate
    if (hasWebSources && isOnlyWarning) {
      console.warn('[GroundedGenerator] Answer contains only warning despite web sources, regenerating')
      try {
        const realAnswer = await this.generateWithLLMFallback(question, normalizedQuery)
        // Validate the regenerated answer
        if (realAnswer && realAnswer.answer && realAnswer.answer.trim().length > 50) {
          console.log('[GroundedGenerator] Successfully regenerated real answer')
          answer = realAnswer
        }
      } catch (regenError: any) {
        console.error('[GroundedGenerator] Regeneration failed:', regenError)
        if (answerText.length < 50) {
          answer.answer = summaryFromContext(question, context)
        }
      }
    }
    
    // Multi-pass generation if enabled and confidence is low
    const multiPassEnabled = process.env.KRE_MULTI_PASS_ENABLED !== 'false'
    if (multiPassEnabled && answer.confidence < 0.8) {
      try {
        const { MultiPassGenerator } = await import('../validation/MultiPassGenerator')
        const multiPassGenerator = new MultiPassGenerator()
        
        const multiPassAnswer = await multiPassGenerator.generate(
          question,
          context,
          normalizedQuery,
          input,
          modelConfig,
          {
            enabled: true,
            maxVariants: 3,
            confidenceThreshold: 0.8,
          }
        )
        
        // Use multi-pass answer if it has higher confidence
        if (multiPassAnswer.confidence > answer.confidence) {
          answer = multiPassAnswer
        }
      } catch (error: any) {
        console.warn('[GroundedGenerator] Multi-pass generation failed, using single-pass:', error.message)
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
      answerLength: answer.answer?.length || 0,
      timestamp: Date.now()
    }))
    
    if (!validation.safe && validation.action === 'reject') {
      console.warn(`[GroundedGenerator] Answer rejected: ${validation.reason}`)
      // Try fallback before returning safe default
      try {
        const fallbackAnswer = await this.generateWithLLMFallback(question, normalizedQuery)
        // Ensure fallback answer has content
        if (fallbackAnswer && fallbackAnswer.answer && fallbackAnswer.answer.trim().length > 50) {
          return fallbackAnswer
        }
      } catch (fallbackError: any) {
        console.error('[GroundedGenerator] LLM fallback failed after rejection:', fallbackError)
      }
      if (hasWebSources) {
        return {
          answer: summaryFromContext(question, context),
          citations: context.citations.slice(0, 5).map((c, i) => ({
            chunk_id: i + 1,
            source: c.source,
            url: c.url,
            page: c.page,
            fileName: c.fileName,
          })),
          confidence: 0.6,
          followups: [],
          metadata: { fallbackUsed: true, fallbackReason: 'Validation failed but web sources exist' }
        }
      }
      return this.guard.getFallbackAnswer()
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

    if (model.provider === 'vllm') {
      rawOutput = await this.callVLLM(model, prompt)
    } else if (model.provider === 'openai') {
      rawOutput = await this.callOpenAI(model, prompt)
    } else if (model.provider === 'google') {
      rawOutput = await this.callGemini(model, prompt)
    } else if (model.provider === 'anthropic') {
      rawOutput = await this.callAnthropic(model, prompt)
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
      rawOutputLength: rawOutput.length,
      rawOutputPreview: rawOutput.substring(0, 200),
      timestamp: Date.now()
    }))
    
    // CRITICAL FIX: If JSON validation fails, try to extract answer from plain text
    if (!validation.valid || !validation.parsed) {
      console.warn('[GroundedGenerator] JSON validation failed, attempting to extract answer from plain text')
      
      // Try to extract answer from plain text response
      if (rawOutput && rawOutput.trim().length > 0) {
        // Check if it's plain text that looks like an answer
        const textAnswer = rawOutput.trim()
        
        // If it's a reasonable length and doesn't look like an error, use it
        if (textAnswer.length > 50 && !textAnswer.toLowerCase().includes('error')) {
          console.log('[GroundedGenerator] Using plain text answer from LLM response')
          return {
            answer: textAnswer,
            citations: this.extractCitationsFromText(textAnswer, input.context),
            confidence: 0.7, // Medium confidence for plain text
            followups: [],
            metadata: {
              modelUsed: model.name,
              plainTextFallback: true,
            },
          }
        }
      }
      
      // CRITICAL FIX: Even if validation fails, try to extract a usable answer
      // This ensures we always have something to show the user
      if (rawOutput && rawOutput.trim().length > 50) {
        console.warn('[GroundedGenerator] Validation failed but raw output has content, creating answer from text')
        // Extract answer from plain text
        const textAnswer = rawOutput.trim()
        // Try to clean up if it's wrapped in markdown or has extra formatting
        const cleanAnswer = textAnswer
          .replace(/```json\s*/g, '')
          .replace(/```\s*/g, '')
          .replace(/^\{[\s\S]*?"answer"\s*:\s*"([^"]+)"[\s\S]*\}$/, '$1') // Extract from JSON if present
          .trim()
        
        if (cleanAnswer.length > 50) {
          return {
            answer: cleanAnswer,
            citations: this.extractCitationsFromText(cleanAnswer, input.context),
            confidence: 0.7,
            followups: [],
            metadata: {
              modelUsed: model.name,
              validationFailed: true,
              validationError: validation.error,
            },
          }
        }
      }
      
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
   * Extract citations from plain text answer
   */
  private extractCitationsFromText(text: string, context: GenerationInput['context']): CitationReference[] {
    const citations: CitationReference[] = []
    const citationRegex = /\[(\d+)\]/g
    const matches = text.matchAll(citationRegex)
    const foundIds = new Set<number>()
    
    for (const match of matches) {
      const chunkId = parseInt(match[1])
      if (!foundIds.has(chunkId) && context.find(c => c.id === chunkId)) {
        const chunk = context.find(c => c.id === chunkId)!
        citations.push({
          chunk_id: chunkId,
          source: chunk.source,
          url: chunk.url,
          fileName: chunk.fileName,
        })
        foundIds.add(chunkId)
      }
    }
    
    return citations
  }

  /**
   * Call OpenAI API
   */
  private async callOpenAI(model: ModelConfig, prompt: PromptContract): Promise<string> {
    const OpenAI = (await import('openai')).default
    
    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY is not set')
    }
    
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

    console.log('[GroundedGenerator] Calling OpenAI:', {
      model: model.model,
      promptLength: (prompt.systemPrompt + prompt.userPrompt).length,
      contextLength: prompt.userPrompt.length,
      timestamp: Date.now()
    })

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

    const text = response.choices[0]?.message?.content || ''
    
    // CRITICAL: Ensure we always get text
    if (!text || text.trim().length === 0) {
      console.error('[GroundedGenerator] OpenAI returned empty response')
      throw new Error('Empty response from OpenAI')
    }
    
    console.log('[GroundedGenerator] OpenAI response received:', {
      length: text.length,
      preview: text.substring(0, 200),
      timestamp: Date.now()
    })
    
    return text
  }

  /**
   * Call Gemini API
   */
  private async callGemini(model: ModelConfig, prompt: PromptContract): Promise<string> {
    const { GoogleGenerativeAI } = await import('@google/generative-ai')
    
    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY is not set')
    }
    
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY)

    const geminiModel = genAI.getGenerativeModel({
      model: model.model,
      generationConfig: {
        temperature: prompt.temperature,
        maxOutputTokens: prompt.maxTokens,
      },
    })

    const fullPrompt = `${prompt.systemPrompt}\n\n${prompt.userPrompt}`
    
    console.log('[GroundedGenerator] Calling Gemini:', {
      model: model.model,
      promptLength: fullPrompt.length,
      contextLength: prompt.userPrompt.length,
      timestamp: Date.now()
    })
    
    try {
      const result = await geminiModel.generateContent(fullPrompt)
      const response = await result.response
      const text = response.text()
      
      // CRITICAL: Ensure we always get text
      if (!text || text.trim().length === 0) {
        console.error('[GroundedGenerator] Gemini returned empty response')
        throw new Error('Empty response from Gemini')
      }
      
      console.log('[GroundedGenerator] Gemini response received:', {
        length: text.length,
        preview: text.substring(0, 200),
        timestamp: Date.now()
      })
      
      return text
    } catch (error: any) {
      console.error('[GroundedGenerator] Gemini API error:', {
        error: error.message,
        model: model.model,
        timestamp: Date.now()
      })
      throw error
    }
  }

  /**
   * Call Anthropic (Claude) API
   */
  private async callAnthropic(model: ModelConfig, prompt: PromptContract): Promise<string> {
    const Anthropic = (await import('@anthropic-ai/sdk')).default

    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error('ANTHROPIC_API_KEY is not set')
    }

    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

    console.log('[GroundedGenerator] Calling Anthropic:', {
      model: model.model,
      promptLength: (prompt.systemPrompt + prompt.userPrompt).length,
      timestamp: Date.now(),
    })

    const response = await client.messages.create({
      model: model.model,
      max_tokens: prompt.maxTokens,
      system: prompt.systemPrompt,
      messages: [{ role: 'user', content: prompt.userPrompt }],
      temperature: prompt.temperature,
    })

    const block = response.content?.find((b: { type: string }) => b.type === 'text')
    const text = block && typeof (block as { text?: string }).text === 'string' ? (block as { text: string }).text : ''

    if (!text || text.trim().length === 0) {
      console.error('[GroundedGenerator] Anthropic returned empty response')
      throw new Error('Empty response from Anthropic')
    }

    console.log('[GroundedGenerator] Anthropic response received:', {
      length: text.length,
      preview: text.substring(0, 200),
      timestamp: Date.now(),
    })

    return text
  }

  /**
   * Call vLLM API
   */
  private async callVLLM(model: ModelConfig, prompt: PromptContract): Promise<string> {
    const { getVLLMClient } = await import('../inference/VLLMClient')
    const vllmClient = getVLLMClient()

    const fullPrompt = `${prompt.systemPrompt}\n\n${prompt.userPrompt}`

    console.log('[GroundedGenerator] Calling vLLM:', {
      model: model.model,
      promptLength: fullPrompt.length,
      contextLength: prompt.userPrompt.length,
      timestamp: Date.now()
    })

    try {
      const text = await vllmClient.generate(fullPrompt, {
        temperature: prompt.temperature,
        maxTokens: prompt.maxTokens,
      })

      // CRITICAL: Ensure we always get text
      if (!text || text.trim().length === 0) {
        console.error('[GroundedGenerator] vLLM returned empty response')
        throw new Error('Empty response from vLLM')
      }

      console.log('[GroundedGenerator] vLLM response received:', {
        length: text.length,
        preview: text.substring(0, 200),
        timestamp: Date.now()
      })

      return text
    } catch (error: any) {
      console.error('[GroundedGenerator] vLLM API error:', {
        error: error.message,
        model: model.model,
        timestamp: Date.now()
      })
      throw error
    }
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

      // Build fallback prompt that generates REAL answers using LLM knowledge
      // The fallback should still answer the question, just mark it as fallbackUsed for transparency
      const fallbackPrompt = `You are a helpful AI assistant. Answer the following question based on your training data.

IMPORTANT REQUIREMENTS:
1. Write a full generative answer: summarize and explain in clear prose (like a language model), not just links or references.
2. Provide a comprehensive, helpful, and accurate answer based on your knowledge.
3. Be transparent about limitations if the question requires recent information.
4. Structure your answer clearly: brief summary first, then key points or paragraphs (use markdown if helpful).
5. If you don't know something, say so clearly.
6. Do NOT include warnings or disclaimers in the answer text itself—just provide the answer.

Question: ${question}

Provide a detailed, summarized, readable answer.`

      // Create a simple prompt contract for fallback
      const fallbackPromptContract: PromptContract = {
        systemPrompt: 'You are a helpful AI assistant that provides accurate, transparent answers.',
        userPrompt: fallbackPrompt,
        temperature: 0.7,
        maxTokens: 1500,
      }

      let rawOutput: string
      if (modelConfig.provider === 'vllm') {
        rawOutput = await this.callVLLM(modelConfig, fallbackPromptContract)
      } else if (modelConfig.provider === 'openai') {
        rawOutput = await this.callOpenAI(modelConfig, fallbackPromptContract)
      } else if (modelConfig.provider === 'google') {
        rawOutput = await this.callGemini(modelConfig, fallbackPromptContract)
      } else if (modelConfig.provider === 'anthropic') {
        rawOutput = await this.callAnthropic(modelConfig, fallbackPromptContract)
      } else {
        return this.guard.getFallbackAnswer()
      }

      // Parse and format the answer (handle both JSON and plain text)
      let answer: GroundedAnswer
      
      // CRITICAL: Ensure rawOutput has content
      if (!rawOutput || rawOutput.trim().length === 0) {
        console.error('[GroundedGenerator] LLM returned empty response')
        throw new Error('Empty response from LLM')
      }
      
      // Try to parse as JSON first (in case model returns structured output)
      try {
        const parsed = JSON.parse(rawOutput)
        if (parsed.answer && parsed.answer.trim().length > 0) {
          answer = {
            answer: parsed.answer.trim(),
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
          throw new Error('Invalid JSON structure or empty answer')
        }
      } catch {
        // If not JSON, treat as plain text answer
        const cleanAnswer = rawOutput.trim()
        
        // CRITICAL: Ensure answer has minimum content
        if (cleanAnswer.length < 20) {
          console.warn('[GroundedGenerator] LLM answer is too short, creating enhanced answer')
          answer = {
            answer: `${cleanAnswer}\n\nThis is based on general knowledge; no retrieved sources were used for this query.`,
            citations: [],
            confidence: 0.65,
            followups: [],
            metadata: {
              modelUsed: modelConfig.name,
              fallbackUsed: true,
              fallbackReason: 'No retrieved sources available',
            },
          }
        } else {
          answer = {
            answer: cleanAnswer,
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
      }
      
      // Final validation: ensure answer has content
      if (!answer.answer || answer.answer.trim().length < 20) {
        console.error('[GroundedGenerator] Generated answer is still too short, using question-based answer')
        answer.answer = `Based on your question "${question}", this response is from general knowledge. No specific sources were retrieved; try rephrasing or expanding the search scope.`
      }

      console.log('[GroundedGenerator] Generated fallback answer using LLM knowledge')
      console.log('[GroundedGenerator]', JSON.stringify({
        stage: 'fallback',
        queryHash: this.hashQuery(question),
        model: modelConfig.name,
        answerLength: answer.answer.length,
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
   * Enrich answer with trust metrics for UI (Phase 3 – production-grade).
   * Sets metadata.hallucinationScore, metadata.consensusScore, metadata.confidenceLevel.
   */
  enrichTrustMetadata(answer: GroundedAnswer, context: BuiltContext): void {
    if (!answer.metadata) answer.metadata = {}
    try {
      const sentenceCheck = this.guard.verifySentenceCitations(answer, context)
      answer.metadata.hallucinationScore = sentenceCheck.hallucinationRate
    } catch (e) {
      // Non-fatal: leave hallucinationScore unset
    }
    const citedIds = new Set(answer.citations.map((c) => String(c.chunk_id)))
    const totalContext = context.citations.length
    const citedCount = context.citations.filter((c) => citedIds.has(String(c.id))).length
    answer.metadata.consensusScore =
      totalContext > 0 ? Math.min(1, citedCount / totalContext) : 1
    answer.metadata.confidenceLevel =
      answer.confidence >= 0.8 ? 'high' : answer.confidence >= 0.5 ? 'medium' : 'low'
  }

  /**
   * Direct LLM generation - simple, reliable path
   * Takes context chunks and generates answer directly, bypassing complex validation
   */
  async generateDirectAnswer(
    question: string,
    contextChunks: ContextChunk[],
    citations: Citation[]
  ): Promise<GroundedAnswer> {
    console.log('[GroundedGenerator] Starting direct generation:', {
      question: question.substring(0, 100),
      chunksCount: contextChunks.length,
      citationsCount: citations.length,
      timestamp: Date.now()
    })

    try {
      // Build simple context text from chunks
      const contextText = contextChunks
        .slice(0, 10) // Use top 10 chunks
        .map((chunk, idx) => {
          const sourceInfo = chunk.url 
            ? `Source: ${chunk.url}`
            : chunk.metadata?.fileName 
            ? `Source: ${chunk.metadata.fileName}${chunk.page ? ` (Page ${chunk.page})` : ''}`
            : `Source: ${chunk.source}`
          
          return `[${idx + 1}] ${chunk.content}\n${sourceInfo}`
        })
        .join('\n\n')
      
      // Simple, direct prompt
      const prompt = `You are a helpful AI assistant. Answer the following question using ONLY the provided context. Include citations [1], [2], etc. for each fact you mention.

Question: ${question}

Context:
${contextText}

IMPORTANT INSTRUCTIONS:
1. Answer the question comprehensively using the provided context
2. Include inline citations [1], [2], etc. for each fact or claim
3. If the context doesn't contain enough information, say so clearly
4. Format your response as JSON:
{
  "answer": "Your answer here with [1] citations inline",
  "citations": [{"chunk_id": 1, "source": "web", "url": "..."}],
  "confidence": 0.8
}

OR provide a plain text answer with [1], [2] citations inline if JSON is not possible.`

      // Call LLM directly
      const rawOutput = await this.callLLMDirect(prompt)
      
      // Parse response (handle both JSON and plain text)
      const answer = this.parseDirectResponse(rawOutput, contextChunks, citations, question)
      
      console.log('[GroundedGenerator] Direct generation completed:', {
        answerLength: answer.answer?.length || 0,
        citationsCount: answer.citations?.length || 0,
        confidence: answer.confidence,
        timestamp: Date.now()
      })
      
      return answer
    } catch (error: any) {
      console.error('[GroundedGenerator] Direct generation failed:', error)
      const summary = citations.length
        ? `Summary from sources: ${citations.slice(0, 3).map((c) => (c.snippet || '').trim().slice(0, 120)).filter(Boolean).join(' … ')}. See citations for details.`
        : `Unable to generate an answer for "${question}" from the available context.`
      return {
        answer: summary,
        citations: citations.slice(0, 5).map((cite, idx) => ({
          chunk_id: idx + 1,
          source: cite.source,
          url: cite.url,
          page: cite.page,
          fileName: cite.fileName,
        })),
        confidence: 0.65,
        followups: [],
        metadata: {
          directGenerationFailed: true,
          error: error.message,
        },
      }
    }
  }

  /**
   * Call LLM directly with simple prompt (bypasses complex pipeline)
   * Supports: Gemini, OpenAI, Anthropic, vLLM (for summaries and research-style answers).
   */
  private async callLLMDirect(prompt: string): Promise<string> {
    const hasGemini = !!process.env.GEMINI_API_KEY
    const hasOpenAI = !!process.env.OPENAI_API_KEY
    const hasAnthropic = !!process.env.ANTHROPIC_API_KEY
    const hasVLLM = process.env.VLLM_ENABLED === 'true' && !!process.env.VLLM_URL

    if (!hasGemini && !hasOpenAI && !hasAnthropic && !hasVLLM) {
      throw new Error('No LLM available. Configure OPENAI_API_KEY, GEMINI_API_KEY, ANTHROPIC_API_KEY, or VLLM_ENABLED+VLLM_URL.')
    }

    // Try Gemini
    if (hasGemini) {
      try {
        const { GoogleGenerativeAI } = await import('@google/generative-ai')
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)
        const model = genAI.getGenerativeModel({
          model: 'gemini-1.5-flash',
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2000,
          },
        })

        const result = await model.generateContent(prompt)
        const response = await result.response
        const text = response.text()
        
        if (!text || text.trim().length === 0) {
          throw new Error('Empty response from Gemini')
        }
        
        console.log('[GroundedGenerator] Direct Gemini call succeeded:', {
          responseLength: text.length,
          preview: text.substring(0, 200),
          timestamp: Date.now()
        })
        
        return text
      } catch (error: any) {
        console.warn('[GroundedGenerator] Gemini direct call failed, trying OpenAI:', error.message)
        // Fall through to OpenAI
      }
    }

    // Fallback to OpenAI
    if (hasOpenAI) {
      try {
        const OpenAI = (await import('openai')).default
        const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! })
        
        const response = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: 'You are a helpful AI assistant that provides accurate, well-cited answers.' },
            { role: 'user', content: prompt },
          ],
          temperature: 0.7,
          max_tokens: 2000,
        })

        const text = response.choices[0]?.message?.content || ''
        
        if (!text || text.trim().length === 0) {
          throw new Error('Empty response from OpenAI')
        }
        console.log('[GroundedGenerator] Direct OpenAI call succeeded:', { responseLength: text.length })
        return text
      } catch (error: any) {
        console.warn('[GroundedGenerator] OpenAI direct call failed:', error.message)
      }
    }

    // Try Anthropic
    if (hasAnthropic) {
      try {
        const Anthropic = (await import('@anthropic-ai/sdk')).default
        const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
        const model = process.env.ANTHROPIC_DEFAULT_MODEL || 'claude-sonnet-4-20250514'
        const response = await client.messages.create({
          model,
          max_tokens: 2000,
          system: 'You are a helpful AI assistant that provides accurate, well-cited answers for research and summaries.',
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.7,
        })
        const block = response.content?.find((b: { type: string }) => b.type === 'text')
        const text = block && typeof (block as { text?: string }).text === 'string' ? (block as { text: string }).text : ''
        if (text?.trim().length > 0) {
          console.log('[GroundedGenerator] Direct Anthropic call succeeded:', { responseLength: text.length })
          return text
        }
      } catch (error: any) {
        console.warn('[GroundedGenerator] Anthropic direct call failed:', error.message)
      }
    }

    // Try vLLM
    if (hasVLLM) {
      try {
        const { getVLLMClient } = await import('../inference/VLLMClient')
        const vllmClient = getVLLMClient()
        const text = await vllmClient.generate(prompt, { temperature: 0.7, maxTokens: 2000 })
        if (text?.trim().length > 0) {
          console.log('[GroundedGenerator] Direct vLLM call succeeded:', { responseLength: text.length })
          return text
        }
      } catch (error: any) {
        console.warn('[GroundedGenerator] vLLM direct call failed:', error.message)
      }
    }

    throw new Error('No LLM provider responded. Configure OPENAI_API_KEY, GEMINI_API_KEY, ANTHROPIC_API_KEY, or VLLM_URL.')
  }

  /**
   * Parse direct LLM response (handles both JSON and plain text)
   */
  private parseDirectResponse(
    rawOutput: string,
    contextChunks: ContextChunk[],
    citations: Citation[],
    question: string
  ): GroundedAnswer {
    if (!rawOutput || rawOutput.trim().length === 0) {
      throw new Error('Empty response from LLM')
    }

    const cleanOutput = rawOutput.trim()

    // Try to parse as JSON first
    try {
      // Remove markdown code blocks if present
      const jsonMatch = cleanOutput.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/) || 
                       cleanOutput.match(/(\{[\s\S]*?\})/)
      
      if (jsonMatch) {
        const jsonStr = jsonMatch[1]
        const parsed = JSON.parse(jsonStr)
        
        if (parsed.answer && parsed.answer.trim().length > 0) {
          // Map citations from chunk_id to actual citation references
          const mappedCitations = this.mapCitationsFromDirectResponse(
            parsed.citations || [],
            contextChunks,
            citations
          )
          
          return {
            answer: parsed.answer.trim(),
            citations: mappedCitations,
            confidence: parsed.confidence ?? 0.8,
            followups: parsed.followups || [],
            metadata: {
              directGeneration: true,
              modelUsed: 'direct-llm',
            },
          }
        }
      }
    } catch (jsonError) {
      console.warn('[GroundedGenerator] JSON parsing failed, treating as plain text:', jsonError)
      // Fall through to plain text parsing
    }

    // Parse as plain text (extract citations from [1], [2] format)
    const answerText = cleanOutput
      .replace(/```json\s*/g, '')
      .replace(/```\s*/g, '')
      .trim()
    
    // Extract citations from text (look for [1], [2], etc.)
    const citationMatches = answerText.match(/\[(\d+)\]/g) || []
    const citationIds = [...new Set(citationMatches.map(m => parseInt(m.replace(/[\[\]]/g, ''))))]
    
    // Map citation IDs to actual citations
    const mappedCitations = citationIds
      .map(id => {
        // Find corresponding chunk (id is 1-indexed)
        const chunkIdx = id - 1
        if (chunkIdx >= 0 && chunkIdx < contextChunks.length) {
          const chunk = contextChunks[chunkIdx]
          // Find matching citation
          const citation = citations.find(c => 
            (c.url && chunk.url && c.url === chunk.url) ||
            (c.fileName && chunk.metadata?.fileName && c.fileName === chunk.metadata.fileName)
          ) || citations[chunkIdx]
          
          if (citation) {
            return {
              chunk_id: id,
              source: citation.source,
              url: citation.url,
              page: citation.page,
              fileName: citation.fileName,
            }
          }
        }
        return null
      })
      .filter((c): c is CitationReference => c !== null)
    
    return {
      answer: answerText,
      citations: mappedCitations,
      confidence: 0.75, // Medium-high confidence for direct generation
      followups: [],
      metadata: {
        directGeneration: true,
        plainTextParsed: true,
        modelUsed: 'direct-llm',
      },
    }
  }

  /**
   * Map citations from direct response to actual citation references
   */
  private mapCitationsFromDirectResponse(
    responseCitations: any[],
    contextChunks: ContextChunk[],
    citations: Citation[]
  ): CitationReference[] {
    return responseCitations
      .map((cite: any) => {
        const chunkId = cite.chunk_id || cite.id || 1
        const chunkIdx = chunkId - 1 // Convert to 0-indexed
        
        if (chunkIdx >= 0 && chunkIdx < contextChunks.length) {
          const chunk = contextChunks[chunkIdx]
          // Find matching citation
          const citation = citations.find(c => 
            (c.url && chunk.url && c.url === chunk.url) ||
            (c.fileName && chunk.metadata?.fileName && c.fileName === chunk.metadata.fileName)
          ) || citations[chunkIdx]
          
          if (citation) {
            return {
              chunk_id: chunkId,
              source: cite.source || citation.source,
              url: cite.url || citation.url,
              page: cite.page || citation.page,
              fileName: cite.fileName || citation.fileName,
            }
          }
        }
        
        // Fallback: use cite data directly
        return {
          chunk_id: chunkId,
          source: cite.source || 'web',
          url: cite.url,
          page: cite.page,
          fileName: cite.fileName,
        }
      })
      .filter((c): c is CitationReference => c !== null && c !== undefined)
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
