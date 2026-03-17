import mongoose, { Schema, Document, Model } from 'mongoose'

export interface IProject extends Document {
  userId: mongoose.Types.ObjectId
  name: string
  description?: string
  color?: string
  createdAt: Date
  updatedAt: Date
}

const ProjectSchema: Schema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    color: {
      type: String,
      default: '#21808d',
    },
  },
  {
    timestamps: true,
  }
)

ProjectSchema.index({ userId: 1, createdAt: -1 })

export default (mongoose.models.Project as Model<IProject>) || mongoose.model<IProject>('Project', ProjectSchema)
