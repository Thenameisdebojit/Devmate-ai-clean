import mongoose from 'mongoose'

const SettingsSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  notifications: {
    email: { type: Boolean, default: true },
    push: { type: Boolean, default: false },
    updates: { type: Boolean, default: true }
  },
  privacy: {
    dataCollection: { type: Boolean, default: false },
    analytics: { type: Boolean, default: true },
    shareData: { type: Boolean, default: false }
  },
  accessibility: {
    fontSize: { 
      type: String, 
      enum: ['small', 'medium', 'large'],
      default: 'medium'
    },
    highContrast: { type: Boolean, default: false }
  },
  kre: {
    defaultFocusMode: {
      type: String,
      enum: ['academic', 'technical', 'general', 'concise'],
      default: 'general'
    },
    defaultModel: {
      type: String,
      enum: ['auto', 'gpt-4o', 'gpt-4o-mini', 'gemini-2.0-flash-exp', 'llama-3.3-70b'],
      default: 'auto'
    },
    citationStyle: {
      type: String,
      enum: ['numeric', 'author-date', 'inline'],
      default: 'numeric'
    },
    enableStreaming: { type: Boolean, default: true },
    enableRelatedQuestions: { type: Boolean, default: true },
    enableMultiHop: { type: Boolean, default: true },
    maxResults: { type: Number, default: 10, min: 5, max: 50 }
  }
}, {
  timestamps: true
})

export default mongoose.models.Settings || mongoose.model('Settings', SettingsSchema)
