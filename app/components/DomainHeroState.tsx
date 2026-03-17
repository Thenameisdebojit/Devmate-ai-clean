'use client'

import { ReactNode } from 'react'
import { useAuthStore } from '../store/useAuthStore'
import { getGreetingMessage } from '@/lib/ui/getGreetingMessage'

interface DomainHeroStateProps {
  children?: ReactNode
}

export default function DomainHeroState({ children }: DomainHeroStateProps) {
  const { user } = useAuthStore()

  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] px-4 sm:px-6 py-12">
      {/* Minimal Branding - Perplexity style (lowercase, minimal) */}
      <div className="mb-10">
        <h1 className="text-2xl sm:text-3xl font-normal text-[#1F2121] dark:text-[#FCFCF9] lowercase tracking-tight">
          {getGreetingMessage(user?.name).toLowerCase()}
        </h1>
      </div>

      {/* Input: wide horizontal length, centered */}
      {children && (
        <div className="w-full max-w-[1120px] mx-auto">
          {children}
        </div>
      )}
    </div>
  )
}
