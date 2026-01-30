/**
 * KRE User Memory Model
 * Stores user preferences, topics, and patterns for personalization
 */

import mongoose, { Schema, Document, Model } from 'mongoose'

export interface IKREUserMemory extends Document {
  userId: string
  preferences: {
    preferredSources: string[]
    topics: string[]
    trustThreshold: number
  }
  knowledgeAssets: Array<{
    assetId: string
    relevanceScore: number
    lastUsedAt: Date
  }>
  queryPatterns: Array<{
    pattern: string
    frequency: number
    lastUsedAt: Date
  }>
  updatedAt: Date
}

const KREUserMemorySchema: Schema = new Schema(
  {
    userId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    preferences: {
      preferredSources: {
        type: [String],
        default: [],
      },
      topics: {
        type: [String],
        default: [],
      },
      trustThreshold: {
        type: Number,
        default: 0.6,
        min: 0,
        max: 1,
      },
    },
    knowledgeAssets: [
      {
        assetId: {
          type: String,
          required: true,
        },
        relevanceScore: {
          type: Number,
          default: 0.5,
          min: 0,
          max: 1,
        },
        lastUsedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    queryPatterns: [
      {
        pattern: {
          type: String,
          required: true,
        },
        frequency: {
          type: Number,
          default: 1,
        },
        lastUsedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
)

KREUserMemorySchema.index({ userId: 1 }, { unique: true })

export default (mongoose.models.KREUserMemory as Model<IKREUserMemory>) ||
  mongoose.model<IKREUserMemory>('KREUserMemory', KREUserMemorySchema)
