'use client'

import { useState } from 'react'
import { useAuthStore } from '@/app/store/useAuthStore'

export default function AccountPage() {
  const { user } = useAuthStore()
  const [fullName, setFullName] = useState(user?.name || '')
  const [username, setUsername] = useState(user?.email?.split('@')[0] || '')
  const [email, setEmail] = useState(user?.email || '')

  const getAvatarInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .substring(0, 2)
  }

  return (
    <div className="max-w-4xl mx-auto p-8">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-8">Account</h1>

      {/* Account Section */}
      <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-6 mb-6">
        <div className="flex items-start gap-6 mb-6">
          {user?.avatar ? (
            <img 
              src={user.avatar} 
              alt={user.name || 'User'} 
              className="w-20 h-20 rounded-full"
            />
          ) : (
            <div className="w-20 h-20 rounded-full bg-gradient-to-r from-[#21808d] to-[#1a6b77] flex items-center justify-center text-white font-semibold text-2xl">
              {getAvatarInitials(user?.name || 'U')}
            </div>
          )}
          <div className="flex-1">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-1">
              {user?.name || 'User'}
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
              {user?.email || 'No email'}
            </p>
            <button className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
              Change avatar
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between py-3 border-b border-gray-200 dark:border-gray-800">
            <div>
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Full Name</label>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{user?.name || 'Not set'}</p>
            </div>
            <button className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
              Change full name
            </button>
          </div>

          <div className="flex items-center justify-between py-3 border-b border-gray-200 dark:border-gray-800">
            <div>
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Username</label>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{user?.email?.split('@')[0] || 'Not set'}</p>
            </div>
            <button className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
              Change username
            </button>
          </div>

          <div className="flex items-center justify-between py-3">
            <div>
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Email</label>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{user?.email || 'Not set'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Subscription Section */}
      <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-6 mb-6">
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">Your Subscription</h2>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-700 dark:text-gray-300">
              Thanks for subscribing to <span className="font-semibold">Devmate</span>
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Explore your new features. Learn more
            </p>
          </div>
          <button className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
            View details
          </button>
        </div>
      </div>

      {/* System Section */}
      <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-6">
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">System</h2>
        <div className="space-y-4">
          <div className="flex items-center justify-between py-3 border-b border-gray-200 dark:border-gray-800">
            <div>
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Support</p>
            </div>
            <button className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
              Contact
            </button>
          </div>

          <div className="flex items-center justify-between py-3 border-b border-gray-200 dark:border-gray-800">
            <div>
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                You are signed in as {user?.email?.split('@')[0] || 'user'}
              </p>
            </div>
            <button className="px-4 py-2 text-sm font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors">
              Sign out
            </button>
          </div>

          <div className="flex items-center justify-between py-3 border-b border-gray-200 dark:border-gray-800">
            <div>
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Sign out of all sessions</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Devices or browsers where you are signed in
              </p>
            </div>
            <button className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
              Sign out of all sessions
            </button>
          </div>

          <div className="flex items-center justify-between py-3">
            <div>
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Delete account</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Permanently delete your account and data
              </p>
            </div>
            <button className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
              Learn more
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
