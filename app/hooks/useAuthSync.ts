'use client'

import { useEffect } from 'react'
import { useSession } from 'next-auth/react'
import { useAuthStore } from '@/app/store/useAuthStore'

export function useAuthSync() {
  const { data: session, status } = useSession()
  const { setUser, setLoading, checkAuth } = useAuthStore()

  useEffect(() => {
    if (status === 'loading') {
      setLoading(true)
    } else if (status === 'authenticated' && session?.user) {
      // Sync session user with Zustand store
      setUser({
        id: session.user.id || '',
        name: session.user.name || '',
        email: session.user.email || '',
        avatar: session.user.image || '',
      })
      setLoading(false)
    } else {
      // Fallback to checkAuth if session is unauthenticated
      checkAuth()
    }
  }, [session, status, setUser, setLoading, checkAuth])
}

export default useAuthSync
