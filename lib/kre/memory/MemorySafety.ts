/**
 * Memory Safety
 * Implements safety rules for memory access
 */

import { AuditLogger } from './MemoryAudit'

export class MemorySafety {
  private auditLogger: AuditLogger

  constructor() {
    this.auditLogger = new AuditLogger()
  }

  /**
   * Verify user has access to memory
   */
  async verifyAccess(
    userId: string,
    memoryUserId: string,
    projectId?: string,
    memoryProjectId?: string
  ): Promise<boolean> {
    // User can only access their own memory
    if (userId !== memoryUserId) {
      await this.auditLogger.log(userId, 'read', 'query', {
        metadata: { error: 'Unauthorized access attempt', memoryUserId },
      })
      return false
    }

    // Project memory must match project ID
    if (projectId && memoryProjectId && projectId !== memoryProjectId) {
      await this.auditLogger.log(userId, 'read', 'project', {
        projectId,
        metadata: { error: 'Project mismatch', memoryProjectId },
      })
      return false
    }

    return true
  }

  /**
   * Check if memory has expired
   */
  isExpired(expiresAt?: Date): boolean {
    if (!expiresAt) {
      return false
    }
    return expiresAt < new Date()
  }

  /**
   * Calculate expiration date
   */
  calculateExpiration(ttlDays: number): Date {
    const expiresAt = new Date()
    expiresAt.setDate(expiresAt.getDate() + ttlDays)
    return expiresAt
  }

  /**
   * Sanitize memory data before storage
   */
  sanitize(data: any): any {
    // Remove sensitive fields
    const sanitized = { ...data }

    // Remove any password-like fields
    if (sanitized.password) {
      delete sanitized.password
    }
    if (sanitized.token) {
      delete sanitized.token
    }
    if (sanitized.apiKey) {
      delete sanitized.apiKey
    }

    return sanitized
  }

  /**
   * Validate memory data before storage
   */
  validate(data: any): { valid: boolean; error?: string } {
    // Check for required fields
    if (!data.userId) {
      return { valid: false, error: 'userId is required' }
    }

    // Check data size (prevent DoS)
    const dataSize = JSON.stringify(data).length
    const maxSize = 10 * 1024 * 1024 // 10MB
    if (dataSize > maxSize) {
      return { valid: false, error: 'Memory data too large' }
    }

    return { valid: true }
  }

  /**
   * Log memory access
   */
  async logAccess(
    userId: string,
    action: 'read' | 'write' | 'clear' | 'delete',
    memoryType: 'query' | 'context' | 'user' | 'project',
    options?: {
      projectId?: string
      query?: string
      metadata?: Record<string, any>
    }
  ): Promise<void> {
    await this.auditLogger.log(userId, action, memoryType, options)
  }
}
