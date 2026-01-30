/**
 * User Role Migration Script
 * Promotes users to super_user or admin roles
 * Can be run via API endpoint or CLI
 */

import { connectDB } from '../lib/mongodb'
import User from '../models/User'

interface MigrationOptions {
  email?: string
  userId?: string
  role: 'super_user' | 'admin'
  setFirstUserAsAdmin?: boolean
}

export async function migrateUserRole(options: MigrationOptions): Promise<{
  success: boolean
  message: string
  user?: any
}> {
  try {
    await connectDB()

    let user

    if (options.setFirstUserAsAdmin) {
      // Set first user as admin
      user = await User.findOne().sort({ createdAt: 1 })
      if (!user) {
        return {
          success: false,
          message: 'No users found in database',
        }
      }
    } else if (options.email) {
      user = await User.findOne({ email: options.email })
    } else if (options.userId) {
      user = await User.findById(options.userId)
    } else {
      return {
        success: false,
        message: 'Either email, userId, or setFirstUserAsAdmin must be provided',
      }
    }

    if (!user) {
      return {
        success: false,
        message: 'User not found',
      }
    }

    // Update role
    user.role = options.role
    await user.save()

    return {
      success: true,
      message: `Successfully promoted user ${user.email} to ${options.role}`,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    }
  } catch (error: any) {
    console.error('[MigrateUserRole] Error:', error)
    return {
      success: false,
      message: error.message || 'Failed to migrate user role',
    }
  }
}

// CLI execution
if (require.main === module) {
  const args = process.argv.slice(2)
  
  if (args.length === 0) {
    console.log(`
Usage:
  npm run migrate:roles -- --email user@example.com --role super_user
  npm run migrate:roles -- --userId <userId> --role admin
  npm run migrate:roles -- --setFirstUserAsAdmin
    `)
    process.exit(1)
  }

  const options: MigrationOptions = {
    role: 'base_user',
  }

  for (let i = 0; i < args.length; i += 2) {
    const key = args[i]
    const value = args[i + 1]

    if (key === '--email') {
      options.email = value
    } else if (key === '--userId') {
      options.userId = value
    } else if (key === '--role') {
      if (value === 'super_user' || value === 'admin') {
        options.role = value
      }
    } else if (key === '--setFirstUserAsAdmin') {
      options.setFirstUserAsAdmin = true
      i-- // No value for this flag
    }
  }

  migrateUserRole(options)
    .then((result) => {
      if (result.success) {
        console.log('✅', result.message)
        process.exit(0)
      } else {
        console.error('❌', result.message)
        process.exit(1)
      }
    })
    .catch((error) => {
      console.error('❌ Error:', error)
      process.exit(1)
    })
}
