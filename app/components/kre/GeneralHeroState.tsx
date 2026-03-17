'use client'

import { ReactNode } from 'react'
import { useAuthStore } from '@/app/store/useAuthStore'
import { getGreetingMessage } from '@/lib/ui/getGreetingMessage'

interface GeneralHeroStateProps {
  children: ReactNode
}

export default function GeneralHeroState({
  children,
}: GeneralHeroStateProps) {
  const { user } = useAuthStore()

  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] px-4 sm:px-6 py-8 sm:py-12">
      {/* Minimal Branding - Perplexity style (lowercase, minimal) */}
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-normal text-[#1F2121] dark:text-[#FCFCF9] lowercase tracking-tight">
          {getGreetingMessage(user?.name).toLowerCase()}
        </h1>
      </div>

      {/* Shared input / composer injected from parent for smooth layout transitions */}
      {children && (
        <div className="w-full max-w-[720px] mx-auto px-3 sm:px-4 md:px-6 lg:px-6">
          {children}
        </div>
      )}
    </div>
  )
}
