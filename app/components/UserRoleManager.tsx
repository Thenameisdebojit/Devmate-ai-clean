'use client'

import { useState, useEffect } from 'react'
import { FiUser, FiShield, FiUsers, FiLoader, FiCheck, FiX } from 'react-icons/fi'
import toast from 'react-hot-toast'

interface User {
  id: string
  name: string
  email: string
  role: 'base_user' | 'super_user' | 'admin'
  createdAt: string
}

interface UserRoleManagerProps {
  currentUserRole?: 'base_user' | 'super_user' | 'admin'
}

export default function UserRoleManager({ currentUserRole }: UserRoleManagerProps) {
  const [users, setUsers] = useState<User[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null)

  useEffect(() => {
    if (currentUserRole === 'admin') {
      loadUsers()
    }
  }, [currentUserRole])

  const loadUsers = async () => {
    try {
      setIsLoading(true)
      const response = await fetch('/api/admin/users')
      if (response.ok) {
        const data = await response.json()
        setUsers(data.users || [])
      } else {
        toast.error('Failed to load users')
      }
    } catch (error) {
      console.error('Failed to load users:', error)
      toast.error('Failed to load users')
    } finally {
      setIsLoading(false)
    }
  }

  const updateUserRole = async (userId: string, newRole: 'base_user' | 'super_user' | 'admin') => {
    try {
      setUpdatingUserId(userId)
      const response = await fetch(`/api/admin/users/${userId}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      })

      if (response.ok) {
        toast.success('User role updated successfully')
        await loadUsers()
      } else {
        const error = await response.json()
        toast.error(error.error || 'Failed to update user role')
      }
    } catch (error) {
      console.error('Failed to update user role:', error)
      toast.error('Failed to update user role')
    } finally {
      setUpdatingUserId(null)
    }
  }

  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'admin':
        return <FiShield className="w-4 h-4" />
      case 'super_user':
        return <FiUsers className="w-4 h-4" />
      default:
        return <FiUser className="w-4 h-4" />
    }
  }

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'admin':
        return 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20'
      case 'super_user':
        return 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/20'
      default:
        return 'text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-800'
    }
  }

  if (currentUserRole !== 'admin') {
    return null
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
          User Role Management
        </h3>
        <button
          onClick={loadUsers}
          className="text-sm text-indigo-600 dark:text-indigo-400 hover:underline"
        >
          Refresh
        </button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-8">
          <FiLoader className="w-6 h-6 animate-spin text-indigo-600" />
        </div>
      ) : users.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-8">
          No users found
        </p>
      ) : (
        <div className="space-y-2">
          {users.map((user) => (
            <div
              key={user.id}
              className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg"
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className={`p-2 rounded ${getRoleColor(user.role)}`}>
                  {getRoleIcon(user.role)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                    {user.name}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                    {user.email}
                  </p>
                </div>
                <span className={`text-xs px-2 py-1 rounded ${getRoleColor(user.role)}`}>
                  {user.role.replace('_', ' ')}
                </span>
              </div>

              <select
                value={user.role}
                onChange={(e) => updateUserRole(user.id, e.target.value as any)}
                disabled={updatingUserId === user.id}
                className="ml-4 px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
              >
                <option value="base_user">Base User</option>
                <option value="super_user">Super User</option>
                <option value="admin">Admin</option>
              </select>

              {updatingUserId === user.id && (
                <FiLoader className="w-4 h-4 animate-spin text-indigo-600 ml-2" />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
