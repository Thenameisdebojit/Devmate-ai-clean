import mongoose, { Schema, Document, Model } from 'mongoose'

export interface IIntegrationToken extends Document {
  userId: string
  provider: 'google_drive' | 'dropbox'
  accessToken: string // Encrypted
  refreshToken?: string // Encrypted
  expiresAt: Date
  createdAt: Date
  updatedAt: Date
}

const IntegrationTokenSchema: Schema = new Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    provider: {
      type: String,
      enum: ['google_drive', 'dropbox'],
      required: true,
    },
    accessToken: {
      type: String,
      required: true,
    },
    refreshToken: {
      type: String,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  }
)

// Compound index for efficient lookups
IntegrationTokenSchema.index({ userId: 1, provider: 1 }, { unique: true })

export default (mongoose.models.IntegrationToken as Model<IIntegrationToken>) || 
  mongoose.model<IIntegrationToken>('IntegrationToken', IntegrationTokenSchema)
