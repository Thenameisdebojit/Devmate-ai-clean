/**
 * KRE Conversation Model
 * Stores multi-turn conversation threads for General domain KRE
 */

import mongoose, { Schema, Document, Model } from 'mongoose'

export interface IKREConversationMessage {
  role: 'user' | 'assistant'
  query?: string // User query
  answer?: string // Assistant answer
  response?: {
    query: string
    answer?: {
      answer: string
      citations: Array<{
        chunk_id: number
        source: string
        url?: string
        fileName?: string
      }>
      confidence: number
    }
    chunks: Array<{
      content: string
      source: string
      url?: string
    }>
    confidence: number
    executionTime: number
  } // Full KRE response
  timestamp: Date
}

export interface IKREConversation extends Document {
  conversationId: string // Unique conversation ID
  userId: string
  domain: string // Always 'general' for KRE
  title?: string // Auto-generated from first query
  messages: IKREConversationMessage[]
  metadata?: {
    projectId?: string
    focusMode?: string
    createdAt: Date
    updatedAt: Date
    messageCount: number
  }
  createdAt: Date
  updatedAt: Date
}

const KREConversationMessageSchema = new Schema({
  role: { type: String, enum: ['user', 'assistant'], required: true },
  query: { type: String },
  answer: { type: String },
  response: { type: Schema.Types.Mixed }, // Full KREResponse object
  timestamp: { type: Date, default: Date.now },
}, { _id: false })

const KREConversationSchema: Schema = new Schema(
  {
    conversationId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    userId: {
      type: String,
      required: true,
      index: true,
    },
    domain: {
      type: String,
      default: 'general',
      index: true,
    },
    title: {
      type: String,
      trim: true,
    },
    messages: [KREConversationMessageSchema],
    metadata: {
      projectId: { type: String },
      focusMode: { type: String },
      createdAt: { type: Date, default: Date.now },
      updatedAt: { type: Date, default: Date.now },
      messageCount: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
  }
)

// Compound indexes
KREConversationSchema.index({ userId: 1, domain: 1, createdAt: -1 })
KREConversationSchema.index({ conversationId: 1, userId: 1 })

export default (mongoose.models.KREConversation as Model<IKREConversation>) ||
  mongoose.model<IKREConversation>('KREConversation', KREConversationSchema)
