/**
 * Prompt Contract - Safety Cage for LLM
 * Enforces context-only answers and citation requirements
 */

import { GenerationInput } from './types'
import { SYSTEM_PROMPT, buildUserPrompt, CODE_QUERY_PROMPT, EXPLANATION_QUERY_PROMPT } from './prompts'

export interface PromptContract {
  systemPrompt: string
  userPrompt: string
  temperature: number
  maxTokens: number
}

export class PromptContractBuilder {
  /**
   * Build prompt contract for grounded generation
   */
  build(input: GenerationInput, options: {
    temperature?: number
    maxTokens?: number
  } = {}): PromptContract {
    // Select system prompt based on query type
    let systemPrompt = SYSTEM_PROMPT
    if (input.queryType === 'code') {
      systemPrompt = CODE_QUERY_PROMPT
    } else if (input.queryType === 'explanation') {
      systemPrompt = EXPLANATION_QUERY_PROMPT
    }

    // Build user prompt with context
    const userPrompt = buildUserPrompt(input)

    // Validate context is not empty
    if (input.context.length === 0) {
      // Return special prompt for no context
      return {
        systemPrompt: `You are a grounded assistant. If no context is provided, you MUST respond with:
{
  "answer": "Not found in the provided sources.",
  "citations": [],
  "confidence": 0.0,
  "followups": []
}`,
        userPrompt: `Question: ${input.question}\n\nContext: No context provided.\n\nRespond with the "Not found" JSON format above.`,
        temperature: 0.1,
        maxTokens: 100,
      }
    }

    return {
      systemPrompt,
      userPrompt,
      temperature: options.temperature || 0.2, // Low temperature for grounded answers
      maxTokens: options.maxTokens || 2000,
    }
  }

  /**
   * Build fallback prompt (simpler, more direct)
   */
  buildFallback(input: GenerationInput): PromptContract {
    const systemPrompt = `Answer the question using ONLY the provided context. Format as JSON:
{
  "answer": "...",
  "citations": [{"chunk_id": 1}],
  "confidence": 0.9
}`

    const contextText = input.context
      .map(c => `[${c.id}] ${c.text}`)
      .join('\n\n')

    const userPrompt = `Question: ${input.question}\n\nContext:\n${contextText}\n\nAnswer using only context.`

    return {
      systemPrompt,
      userPrompt,
      temperature: 0.1,
      maxTokens: 1500,
    }
  }
}
