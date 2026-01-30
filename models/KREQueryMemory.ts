/**
 * KRE Query Memory Model
 * Stores past queries with responses for reuse
 */

import mongoose, { Schema, Document, Model } from 'mongoose'
import { NormalizedQuery } from '@/lib/kre/types'
import { KREResponse } from '@/lib/kre/types'

export interface IKREQueryMemory extends Document {
  queryHash: string
  normalizedQuery: NormalizedQuery
  userId: string
  projectId?: string
  response: KREResponse
  confidence: number
  usageCount: number
  lastUsedAt: Date
  createdAt: Date
  expiresAt?: Date
}

const KREQueryMemorySchema: Schema = new Schema(
  {
    queryHash: {
      type: String,
      required: true,
      index: true,
    },
    normalizedQuery: {
      type: Schema.Types.Mixed,
      required: true,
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
    response: {
      type: Schema.Types.Mixed,
      required: true,
    },
    confidence: {
      type: Number,
      required: true,
      min: 0,
      max: 1,
    },
    usageCount: {
      type: Number,
      default: 1,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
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

// Compound indexes for efficient lookups
KREQueryMemorySchema.index({ userId: 1, queryHash: 1 })
KREQueryMemorySchema.index({ userId: 1, projectId: 1, queryHash: 1 })
KREQueryMemorySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export default (mongoose.models.KREQueryMemory as Model<IKREQueryMemory>) ||
  mongoose.model<IKREQueryMemory>('KREQueryMemory', KREQueryMemorySchema)
