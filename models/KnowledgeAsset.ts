import mongoose, { Schema, Document, Model } from 'mongoose'

export interface IKnowledgeAsset extends Document {
  assetId: string
  fileName: string
  status: 'pending' | 'processing' | 'chunking' | 'embedding' | 'ready' | 'failed'
  chunksCount: number
  domain: 'general' | 'research' | 'ds'
  userId: string
  projectId?: string
  uploadedAt: Date
  processedAt?: Date
  error?: string
  metadata?: {
    fileSize?: number
    pageCount?: number
    tableCount?: number
    modality?: string
    mimeType?: string
    tags?: string[]
  }
}

const KnowledgeAssetSchema: Schema = new Schema(
  {
    assetId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    fileName: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'chunking', 'embedding', 'ready', 'failed'],
      default: 'pending',
      index: true,
    },
    chunksCount: {
      type: Number,
      default: 0,
    },
    domain: {
      type: String,
      enum: ['general', 'research', 'ds'],
      default: 'general',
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
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
    processedAt: {
      type: Date,
    },
    error: {
      type: String,
    },
    metadata: {
      type: {
        fileSize: Number,
        pageCount: Number,
        tableCount: Number,
        modality: String,
        mimeType: String,
        tags: [String],
      },
      default: {},
    },
  },
  {
    timestamps: true,
  }
)

KnowledgeAssetSchema.index({ userId: 1, domain: 1 })
KnowledgeAssetSchema.index({ userId: 1, status: 1 })
KnowledgeAssetSchema.index({ projectId: 1, domain: 1 })

export default (mongoose.models.KnowledgeAsset as Model<IKnowledgeAsset>) || 
  mongoose.model<IKnowledgeAsset>('KnowledgeAsset', KnowledgeAssetSchema)
