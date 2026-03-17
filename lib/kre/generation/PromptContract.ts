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
    conversationHistory?: string
  } = {}): PromptContract {
    // Select system prompt based on query type
    let systemPrompt = SYSTEM_PROMPT
    if (input.queryType === 'code') {
      systemPrompt = CODE_QUERY_PROMPT
    } else if (input.queryType === 'explanation') {
      systemPrompt = EXPLANATION_QUERY_PROMPT
    }

    // Build user prompt with context and conversation history
    const userPrompt = buildUserPrompt({
      ...input,
      conversationHistory: options.conversationHistory,
    })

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
   * Build strict prompt with explicit structure requirements (for retry)
   */
  buildStrictPrompt(input: GenerationInput, options: {
    temperature?: number
    maxTokens?: number
  } = {}): PromptContract {
    const strictSystemPrompt = `${SYSTEM_PROMPT}

═══════════════════════════════════════════════════════════════
STRICT STRUCTURE REQUIREMENTS (RETRY MODE):
═══════════════════════════════════════════════════════════════
Your answer MUST follow this exact structure:

1. SUMMARY (1-2 sentences): Concise overview with citation [1]
2. KEY POINTS (bullet list):
   • Point 1 with citation [2]
   • Point 2 with citation [3]
   • Point 3 with citation [1]
3. All factual claims MUST have citations
4. Use bullet points (•) or numbered list
5. No paragraphs without structure

Example:
"React is a JavaScript library [1]. Key features:
• Component-based architecture [1]
• Virtual DOM for performance [2]
• One-way data binding [1]"`

    const userPrompt = buildUserPrompt({
      ...input,
      conversationHistory: options.conversationHistory,
    })

    return {
      systemPrompt: strictSystemPrompt,
      userPrompt,
      temperature: options.temperature || 0.1, // Even lower temperature for strict mode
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
