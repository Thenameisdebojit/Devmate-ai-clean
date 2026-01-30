/**
 * Memory Audit
 * Logs all memory access for audit trail
 */

import mongoose, { Schema, Document, Model } from 'mongoose'

export interface IMemoryAudit extends Document {
  userId: string
  projectId?: string
  action: 'read' | 'write' | 'clear' | 'delete'
  memoryType: 'query' | 'context' | 'user' | 'project'
  query?: string
  timestamp: Date
  metadata?: Record<string, any>
}

const MemoryAuditSchema: Schema = new Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    projectId: {
      type: String,
      index: true,
    },
    action: {
      type: String,
      enum: ['read', 'write', 'clear', 'delete'],
      required: true,
    },
    memoryType: {
      type: String,
      enum: ['query', 'context', 'user', 'project'],
      required: true,
    },
    query: {
      type: String,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
)

// Indexes for efficient queries
MemoryAuditSchema.index({ userId: 1, timestamp: -1 })
MemoryAuditSchema.index({ projectId: 1, timestamp: -1 })
MemoryAuditSchema.index({ action: 1, timestamp: -1 })

// TTL index - keep audit logs for 90 days
MemoryAuditSchema.index({ timestamp: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 })

const MemoryAudit =
  (mongoose.models.MemoryAudit as Model<IMemoryAudit>) ||
  mongoose.model<IMemoryAudit>('MemoryAudit', MemoryAuditSchema)

export class AuditLogger {
  /**
   * Log memory access
   */
  async log(
    userId: string,
    action: 'read' | 'write' | 'clear' | 'delete',
    memoryType: 'query' | 'context' | 'user' | 'project',
    options?: {
      projectId?: string
      query?: string
      metadata?: Record<string, any>
    }
  ): Promise<void> {
    try {
      await MemoryAudit.create({
        userId,
        projectId: options?.projectId,
        action,
        memoryType,
        query: options?.query,
        timestamp: new Date(),
        metadata: options?.metadata,
      })
    } catch (error) {
      // Don't fail on audit logging errors
      console.error('[MemoryAudit] Failed to log:', error)
    }
  }

  /**
   * Get audit history for user
   */
  async getHistory(
    userId: string,
    options?: {
      projectId?: string
      limit?: number
      startDate?: Date
      endDate?: Date
    }
  ): Promise<IMemoryAudit[]> {
    const filter: any = { userId }

    if (options?.projectId) {
      filter.projectId = options.projectId
    }

    if (options?.startDate || options?.endDate) {
      filter.timestamp = {}
      if (options.startDate) {
        filter.timestamp.$gte = options.startDate
      }
      if (options.endDate) {
        filter.timestamp.$lte = options.endDate
      }
    }

    return await MemoryAudit.find(filter)
      .sort({ timestamp: -1 })
      .limit(options?.limit || 100)
  }
}

export default AuditLogger
