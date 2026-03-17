/**
 * KRE Feedback Model (Phase 2 production)
 * Stores "Was this accurate?" feedback for General domain KRE answers.
 * Used for accuracy rate, NPS aggregation, and continuous improvement.
 */

import mongoose, { Schema, Document, Model } from 'mongoose'

export interface IKREFeedback extends Document {
  answerId: string
  userId: string
  query?: string
  response_accurate: boolean
  comment?: string
  domain: string
  createdAt: Date
}

const KREFeedbackSchema: Schema = new Schema(
  {
    answerId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    query: { type: String, trim: true },
    response_accurate: { type: Boolean, required: true },
    comment: { type: String, trim: true, maxlength: 2000 },
    domain: { type: String, default: 'general', index: true },
  },
  { timestamps: true }
)

KREFeedbackSchema.index({ userId: 1, createdAt: -1 })
KREFeedbackSchema.index({ answerId: 1, userId: 1 }, { unique: true }) // One feedback per user per answer

export default (mongoose.models.KREFeedback as Model<IKREFeedback>) ||
  mongoose.model<IKREFeedback>('KREFeedback', KREFeedbackSchema)
