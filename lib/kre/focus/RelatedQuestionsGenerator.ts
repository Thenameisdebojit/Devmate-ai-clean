/**
 * Related Questions Generator
 * Generates follow-up questions based on the answer and context
 */

import { GoogleGenerativeAI } from '@google/generative-ai'
import { GroundedAnswer } from '../generation/types'
import { BuiltContext } from '../context/types'

export class RelatedQuestionsGenerator {
  private genAI: GoogleGenerativeAI | null = null
  private enabled: boolean

  constructor() {
    const apiKey = process.env.GOOGLE_AI_API_KEY
    this.enabled = process.env.KRE_RELATED_QUESTIONS_ENABLED !== 'false' && !!apiKey
    
    if (this.enabled && apiKey) {
      this.genAI = new GoogleGenerativeAI(apiKey)
    }
  }

  /**
   * Generate related questions based on answer and context
   */
  async generate(
    originalQuery: string,
    answer: GroundedAnswer,
    context: BuiltContext,
    maxQuestions: number = 3
  ): Promise<string[]> {
    if (!this.enabled || !this.genAI) {
      return this.generateHeuristic(originalQuery, answer, maxQuestions)
    }

    try {
      const model = this.genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' })
      
      // Build context summary
      const contextSummary = context.citations
        .slice(0, 5)
        .map(c => c.snippet || c.url || '')
        .join('\n')
        .substring(0, 1000)

      const prompt = `Generate ${maxQuestions} related follow-up questions based on the original query and answer.

Original Query: ${originalQuery}

Answer Summary: ${answer.answer.substring(0, 500)}

Available Context Topics: ${contextSummary}

Generate ${maxQuestions} related questions that:
1. Explore related aspects of the topic
2. Ask for more details on specific points
3. Are answerable from the available context
4. Are concise and clear

Return ONLY a JSON array of question strings, no other text:
["question 1", "question 2", "question 3"]`

      const result = await model.generateContent(prompt)
      const response = result.response.text()
      
      // Parse JSON array
      const jsonMatch = response.match(/\[[\s\S]*\]/)
      if (jsonMatch) {
        const questions = JSON.parse(jsonMatch[0])
        if (Array.isArray(questions) && questions.length > 0) {
          return questions
            .filter((q: any) => typeof q === 'string' && q.trim().length > 10)
            .slice(0, maxQuestions)
        }
      }

      // Fallback to heuristic
      return this.generateHeuristic(originalQuery, answer, maxQuestions)
    } catch (error: any) {
      console.error('[RelatedQuestionsGenerator] Error generating questions:', error)
      return this.generateHeuristic(originalQuery, answer, maxQuestions)
    }
  }

  /**
   * Generate heuristic-based related questions
   */
  private generateHeuristic(
    originalQuery: string,
    answer: GroundedAnswer,
    maxQuestions: number
  ): string[] {
    const questions: string[] = []
    const queryLower = originalQuery.toLowerCase()

    // Extract key terms from query
    const keyTerms = originalQuery
      .split(/\s+/)
      .filter(w => w.length > 4)
      .slice(0, 3)

    // Generate question templates
    const templates = [
      `What are the main ${keyTerms[0] || 'aspects'}?`,
      `How does ${keyTerms[0] || 'this'} work?`,
      `What are the benefits of ${keyTerms[0] || 'this'}?`,
      `Tell me more about ${keyTerms[0] || 'this'}`,
      `What are examples of ${keyTerms[0] || 'this'}?`,
    ]

    // Select questions based on query type
    if (queryLower.includes('what') || queryLower.includes('who')) {
      questions.push(`How does ${keyTerms[0] || 'this'} work?`)
      questions.push(`What are the benefits of ${keyTerms[0] || 'this'}?`)
    } else if (queryLower.includes('how')) {
      questions.push(`What is ${keyTerms[0] || 'this'}?`)
      questions.push(`Why is ${keyTerms[0] || 'this'} important?`)
    } else {
      questions.push(...templates.slice(0, 2))
    }

    // Add generic follow-up
    if (questions.length < maxQuestions) {
      questions.push(`Tell me more about ${keyTerms[0] || 'this topic'}`)
    }

    return questions.slice(0, maxQuestions)
  }
}
