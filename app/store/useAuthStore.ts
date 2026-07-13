import { create } from 'zustand'
import { signIn as nextAuthSignIn, signOut as nextAuthSignOut, useSession } from 'next-auth/react'

export interface User {
  id: string
  name: string
  email: string
  avatar?: string
  role?: 'base_user' | 'super_user' | 'admin'
}

interface AuthStore {
  user: User | null
  isLoading: boolean
  isAuthenticated: boolean
  setUser: (user: User | null) => void
  setLoading: (loading: boolean) => void
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>
  signup: (name: string, email: string, password: string) => Promise<{ success: boolean; error?: string }>
  logout: () => Promise<void>
  checkAuth: () => Promise<void>
}

export const useAuthStore = create<AuthStore>((set, get) => ({
  user: null,
  isLoading: true,
  isAuthenticated: false,

  setUser: (user) => set({ user, isAuthenticated: !!user }),
  setLoading: (loading) => set({ isLoading: loading }),

  login: async (email, password) => {
    try {
      // Use NextAuth's signIn for credentials
      const result = await nextAuthSignIn('credentials', {
        email,
        password,
        redirect: false,
      })

      if (result?.error) {
        return { success: false, error: result.error }
      }

      // Fetch user data
      const response = await fetch('/api/auth/me')
      if (response.ok) {
        const data = await response.json()
        set({ user: data.user, isAuthenticated: true })
      }

      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message || 'Login failed' }
    }
  },

  signup: async (name, email, password) => {
    try {
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      })

      const data = await response.json()

      if (!response.ok) {
        return { success: false, error: data.error || 'Signup failed' }
      }

      // Automatically sign in after signup
      const signInResult = await nextAuthSignIn('credentials', {
        email,
        password,
        redirect: false,
      })

      if (signInResult?.error) {
        return { success: false, error: signInResult.error }
      }

      set({ user: data.user, isAuthenticated: true })
      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message || 'Signup failed' }
    }
  },

  logout: async () => {
    try {
      await nextAuthSignOut({ redirect: false })
      set({ user: null, isAuthenticated: false })
    } catch (error) {
      console.error('Logout error:', error)
    }
  },

  checkAuth: async () => {
    try {
      set({ isLoading: true })
      
      const response = await fetch('/api/auth/me', {
        cache: 'no-store',
      })
      
      if (response.ok) {
        const data = await response.json()
        set({ user: data.user, isAuthenticated: true, isLoading: false })
      } else {
        set({ user: null, isAuthenticated: false, isLoading: false })
      }
    } catch (error) {
      console.error('Auth check error:', error)
      set({ user: null, isAuthenticated: false, isLoading: false })
    }
  },
}))
