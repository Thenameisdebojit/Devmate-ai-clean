/**
 * Conversation Manager
 * Manages multi-turn conversation threads for General KRE
 */

import KREConversation, { IKREConversation, IKREConversationMessage } from '@/models/KREConversation'
import { KREResponse } from '../types'
import { nanoid } from 'nanoid'

export interface ConversationOptions {
  userId: string
  domain?: string // Always 'general' for KRE
  projectId?: string
  focusMode?: string
  title?: string
}

export interface ConversationContext {
  conversationId: string
  previousQueries: string[]
  previousAnswers: string[]
  conversationSummary?: string
  messageCount: number
}

export class ConversationManager {
  /**
   * Create a new conversation thread
   */
  async createConversation(options: ConversationOptions): Promise<string> {
    const conversationId = `kre-conv-${nanoid(12)}`
    
    const conversation = new KREConversation({
      conversationId,
      userId: options.userId,
      domain: options.domain || 'general',
      title: options.title || 'New Conversation',
      messages: [],
      metadata: {
        projectId: options.projectId,
        focusMode: options.focusMode,
        createdAt: new Date(),
        updatedAt: new Date(),
        messageCount: 0,
      },
    })

    await conversation.save()
    return conversationId
  }

  /**
   * Get conversation by ID
   */
  async getConversation(
    conversationId: string,
    userId: string
  ): Promise<IKREConversation | null> {
    return KREConversation.findOne({
      conversationId,
      userId,
      domain: 'general', // Strict General domain isolation
    }).lean()
  }

  /**
   * Get all conversations for a user
   */
  async getUserConversations(
    userId: string,
    limit: number = 50
  ): Promise<IKREConversation[]> {
    return KREConversation.find({
      userId,
      domain: 'general', // Strict General domain isolation
    })
      .sort({ updatedAt: -1 })
      .limit(limit)
      .lean()
  }

  /**
   * Add a message to conversation
   */
  async addMessage(
    conversationId: string,
    userId: string,
    message: {
      role: 'user' | 'assistant'
      query?: string
      answer?: string
      response?: KREResponse
    }
  ): Promise<void> {
    const conversation = await KREConversation.findOne({
      conversationId,
      userId,
      domain: 'general', // Strict General domain isolation
    })

    if (!conversation) {
      throw new Error(`Conversation ${conversationId} not found`)
    }

    const conversationMessage: IKREConversationMessage = {
      role: message.role,
      query: message.query,
      answer: message.answer,
      response: message.response as any,
      timestamp: new Date(),
    }

    conversation.messages.push(conversationMessage)
    
    // Update metadata
    conversation.metadata = {
      ...conversation.metadata,
      updatedAt: new Date(),
      messageCount: conversation.messages.length,
    }

    // Auto-generate title from first query if not set
    if (!conversation.title && message.query) {
      conversation.title = message.query.substring(0, 60) + (message.query.length > 60 ? '...' : '')
    }

    await conversation.save()
  }

  /**
   * Get conversation context for prompt building
   */
  async getConversationContext(
    conversationId: string,
    userId: string,
    maxMessages: number = 10
  ): Promise<ConversationContext | null> {
    const conversation = await this.getConversation(conversationId, userId)
    
    if (!conversation || conversation.messages.length === 0) {
      return null
    }

    // Get recent messages (last N messages)
    const recentMessages = conversation.messages.slice(-maxMessages)
    
    const previousQueries: string[] = []
    const previousAnswers: string[] = []

    for (const msg of recentMessages) {
      if (msg.role === 'user' && msg.query) {
        previousQueries.push(msg.query)
      } else if (msg.role === 'assistant' && msg.answer) {
        previousAnswers.push(msg.answer)
      }
    }

    return {
      conversationId,
      previousQueries,
      previousAnswers,
      messageCount: conversation.messages.length,
    }
  }

  /**
   * Delete conversation
   */
  async deleteConversation(conversationId: string, userId: string): Promise<boolean> {
    const result = await KREConversation.deleteOne({
      conversationId,
      userId,
      domain: 'general', // Strict General domain isolation
    })
    
    return result.deletedCount > 0
  }

  /**
   * Update conversation title
   */
  async updateTitle(
    conversationId: string,
    userId: string,
    title: string
  ): Promise<void> {
    await KREConversation.updateOne(
      {
        conversationId,
        userId,
        domain: 'general', // Strict General domain isolation
      },
      {
        $set: { title },
      }
    )
  }

  /**
   * Update conversation project
   */
  async updateProjectId(
    conversationId: string,
    userId: string,
    projectId: string | null
  ): Promise<boolean> {
    const conversation = await KREConversation.findOne({
      conversationId,
      userId,
      domain: 'general',
    })
    if (!conversation) return false
    conversation.metadata = {
      ...conversation.metadata,
      projectId: projectId ?? undefined,
      updatedAt: new Date(),
    }
    await conversation.save()
    return true
  }
}
