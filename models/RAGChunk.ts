import mongoose, { Schema, Document, Model } from 'mongoose'

export interface IRAGChunk extends Document {
  chunkId: string
  assetId: string
  text: string
  tokens: number
  pageNumber?: number
  sectionTitle?: string
  startIndex: number
  endIndex: number
  domain: 'general' | 'research' | 'ds'
  userId: string
  projectId?: string
  fileName: string
  uploadedAt: Date
  metadata?: {
    isTable?: boolean
    tableMarkdown?: string
    isDiagram?: boolean
    diagramType?: string
  }
}

const RAGChunkSchema: Schema = new Schema(
  {
    chunkId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    assetId: {
      type: String,
      required: true,
      index: true,
    },
    text: {
      type: String,
      required: true,
    },
    tokens: {
      type: Number,
      required: true,
    },
    pageNumber: {
      type: Number,
    },
    sectionTitle: {
      type: String,
    },
    startIndex: {
      type: Number,
      required: true,
    },
    endIndex: {
      type: Number,
      required: true,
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
    fileName: {
      type: String,
      required: true,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
    metadata: {
      type: {
        isTable: Boolean,
        tableMarkdown: String,
        isDiagram: Boolean,
        diagramType: String,
      },
      default: {},
    },
  },
  {
    timestamps: true,
  }
)

RAGChunkSchema.index({ assetId: 1 })
RAGChunkSchema.index({ userId: 1, domain: 1 })
RAGChunkSchema.index({ projectId: 1, domain: 1 })

export default (mongoose.models.RAGChunk as Model<IRAGChunk>) || 
  mongoose.model<IRAGChunk>('RAGChunk', RAGChunkSchema)
