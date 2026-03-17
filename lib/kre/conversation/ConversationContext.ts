/**
 * Conversation Context Builder
 * Builds conversation context for multi-turn prompts
 */

import { ConversationContext } from './ConversationManager'

export interface ConversationPromptContext {
  conversationHistory: string
  previousQueries: string[]
  conversationSummary?: string
}

export class ConversationContextBuilder {
  /**
   * Build conversation history text for prompts
   */
  buildConversationHistory(context: ConversationContext | null): ConversationPromptContext {
    if (!context || context.previousQueries.length === 0) {
      return {
        conversationHistory: '',
        previousQueries: [],
      }
    }

    // Build conversation history text
    const historyLines: string[] = []
    
    // Include last 5 query-answer pairs
    const recentPairs = Math.min(5, context.previousQueries.length)
    const startIdx = context.previousQueries.length - recentPairs
    
    for (let i = startIdx; i < context.previousQueries.length; i++) {
      const query = context.previousQueries[i]
      const answer = context.previousAnswers[i] || ''
      
      historyLines.push(`User: ${query}`)
      if (answer) {
        // Truncate long answers
        const truncatedAnswer = answer.length > 200 
          ? answer.substring(0, 200) + '...' 
          : answer
        historyLines.push(`Assistant: ${truncatedAnswer}`)
      }
      historyLines.push('') // Empty line between pairs
    }

    const conversationHistory = historyLines.join('\n')

    return {
      conversationHistory,
      previousQueries: context.previousQueries,
      conversationSummary: context.conversationSummary,
    }
  }

  /**
   * Detect if current query is a follow-up
   */
  isFollowUpQuery(
    currentQuery: string,
    previousQueries: string[]
  ): boolean {
    if (previousQueries.length === 0) return false

    // Check for follow-up indicators
    const followUpIndicators = [
      'what about',
      'how about',
      'tell me more',
      'explain',
      'elaborate',
      'also',
      'and',
      'what',
      'when',
      'where',
      'who',
      'why',
      'how',
      'can you',
      'could you',
    ]

    const lowerQuery = currentQuery.toLowerCase().trim()
    
    // If query starts with follow-up indicator, likely a follow-up
    for (const indicator of followUpIndicators) {
      if (lowerQuery.startsWith(indicator)) {
        return true
      }
    }

    // If query is very short (< 10 chars) and previous queries exist, likely follow-up
    if (lowerQuery.length < 10 && previousQueries.length > 0) {
      return true
    }

    // If query doesn't contain key nouns from previous queries, might be follow-up
    // (simple heuristic - could be improved with NLP)
    return false
  }

  /**
   * Enhance query with conversation context
   */
  enhanceQueryWithContext(
    query: string,
    context: ConversationContext | null
  ): string {
    if (!context || context.previousQueries.length === 0) {
      return query
    }

    const isFollowUp = this.isFollowUpQuery(query, context.previousQueries)
    
    if (!isFollowUp) {
      return query
    }

    // For follow-ups, prepend context from last query
    const lastQuery = context.previousQueries[context.previousQueries.length - 1]
    
    // Simple enhancement: if query is very short, assume it's about the last topic
    if (query.length < 20 && lastQuery) {
      return `${lastQuery} ${query}`.trim()
    }

    return query
  }
}
