/**
 * KRE Project Memory Model
 * Stores project-specific documents, answers, and context
 */

import mongoose, { Schema, Document, Model } from 'mongoose'
import { GroundedAnswer } from '@/lib/kre/generation/types'

export interface IKREProjectMemory extends Document {
  projectId: string
  userId: string
  documents: Array<{
    filePath: string
    relevanceScore: number
    lastAccessedAt: Date
  }>
  pastAnswers: Array<{
    query: string
    answer: GroundedAnswer
    confidence: number
    createdAt: Date
  }>
  domainContext: {
    domain: string
    commonTerms: string[]
    techStack: string[]
  }
  updatedAt: Date
}

const KREProjectMemorySchema: Schema = new Schema(
  {
    projectId: {
      type: String,
      required: true,
      index: true,
    },
    userId: {
      type: String,
      required: true,
      index: true,
    },
    documents: [
      {
        filePath: {
          type: String,
          required: true,
        },
        relevanceScore: {
          type: Number,
          default: 0.5,
          min: 0,
          max: 1,
        },
        lastAccessedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    pastAnswers: [
      {
        query: {
          type: String,
          required: true,
        },
        answer: {
          type: Schema.Types.Mixed,
          required: true,
        },
        confidence: {
          type: Number,
          required: true,
          min: 0,
          max: 1,
        },
        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    domainContext: {
      domain: {
        type: String,
        default: 'general',
      },
      commonTerms: {
        type: [String],
        default: [],
      },
      techStack: {
        type: [String],
        default: [],
      },
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
)

// Compound indexes
KREProjectMemorySchema.index({ projectId: 1, userId: 1 })
KREProjectMemorySchema.index({ projectId: 1 })

export default (mongoose.models.KREProjectMemory as Model<IKREProjectMemory>) ||
  mongoose.model<IKREProjectMemory>('KREProjectMemory', KREProjectMemorySchema)
