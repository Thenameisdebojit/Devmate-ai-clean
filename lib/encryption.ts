/**
 * Encryption utility for sensitive data (OAuth tokens)
 * Uses AES-256-GCM for authenticated encryption
 */

import crypto from 'crypto'

// Get encryption key from environment or generate a default (for development only)
// AES-256 requires a 32-byte (256-bit) key
let ENCRYPTION_KEY: Buffer

if (process.env.ENCRYPTION_KEY) {
  // If provided, ensure it's 32 bytes by hashing it
  ENCRYPTION_KEY = crypto.createHash('sha256').update(process.env.ENCRYPTION_KEY).digest()
} else {
  console.warn('[Encryption] ENCRYPTION_KEY not set, using default (NOT SECURE FOR PRODUCTION)')
  // Default dev key - MUST be changed in production
  ENCRYPTION_KEY = crypto.createHash('sha256').update('default-dev-key-change-in-production').digest()
}

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 16
const AUTH_TAG_LENGTH = 16

/**
 * Encrypt a string value
 */
export function encrypt(text: string): string {
  try {
    const iv = crypto.randomBytes(IV_LENGTH)
    const cipher = crypto.createCipheriv(ALGORITHM, ENCRYPTION_KEY, iv)
    
    let encrypted = cipher.update(text, 'utf8', 'hex')
    encrypted += cipher.final('hex')
    
    const authTag = cipher.getAuthTag()
    
    // Return format: iv:authTag:encrypted
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`
  } catch (error) {
    console.error('[Encryption] Encrypt error:', error)
    throw new Error('Failed to encrypt data')
  }
}

/**
 * Decrypt an encrypted string
 */
export function decrypt(encryptedText: string): string {
  try {
    const parts = encryptedText.split(':')
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted format')
    }
    
    const [ivHex, authTagHex, encrypted] = parts
    const iv = Buffer.from(ivHex, 'hex')
    const authTag = Buffer.from(authTagHex, 'hex')
    
    const decipher = crypto.createDecipheriv(ALGORITHM, ENCRYPTION_KEY, iv)
    decipher.setAuthTag(authTag)
    
    let decrypted = decipher.update(encrypted, 'hex', 'utf8')
    decrypted += decipher.final('utf8')
    
    return decrypted
  } catch (error) {
    console.error('[Encryption] Decrypt error:', error)
    throw new Error('Failed to decrypt data')
  }
}
