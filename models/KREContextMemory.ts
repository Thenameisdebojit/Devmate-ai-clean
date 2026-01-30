/**
 * KRE Context Memory Model
 * Stores best context chunks per topic for enrichment
 */

import mongoose, { Schema, Document, Model } from 'mongoose'
import { ContextChunk } from '@/lib/kre/types'

export interface IKREContextMemory extends Document {
  topic: string
  keywords: string[]
  userId: string
  projectId?: string
  chunks: ContextChunk[]
  sources: {
    web: number
    kb: number
    workspace: number
    image: number
  }
  qualityScore: number
  lastUpdatedAt: Date
  usageCount: number
  expiresAt?: Date
}

const KREContextMemorySchema: Schema = new Schema(
  {
    topic: {
      type: String,
      required: true,
      index: true,
    },
    keywords: {
      type: [String],
      required: true,
      index: true,
    },
    userId: {
      type: String,
      required: true,
      index: true,
    },
    projectId: {
      type: String,
      index: true,
    },
    chunks: {
      type: [Schema.Types.Mixed],
      required: true,
    },
    sources: {
      web: { type: Number, default: 0 },
      kb: { type: Number, default: 0 },
      workspace: { type: Number, default: 0 },
      image: { type: Number, default: 0 },
    },
    qualityScore: {
      type: Number,
      required: true,
      min: 0,
      max: 1,
    },
    lastUpdatedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    usageCount: {
      type: Number,
      default: 1,
    },
    expiresAt: {
      type: Date,
      index: { expireAfterSeconds: 0 }, // TTL index
    },
  },
  {
    timestamps: true,
  }
)

// Compound indexes
KREContextMemorySchema.index({ userId: 1, topic: 1 })
KREContextMemorySchema.index({ userId: 1, projectId: 1, topic: 1 })
KREContextMemorySchema.index({ keywords: 1 })
KREContextMemorySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export default (mongoose.models.KREContextMemory as Model<IKREContextMemory>) ||
  mongoose.model<IKREContextMemory>('KREContextMemory', KREContextMemorySchema)
