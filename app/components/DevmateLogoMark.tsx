'use client'

import Image from 'next/image'

interface DevmateLogoMarkProps {
  size?: 'sm' | 'md'
  variant?: 'default' | 'app'
  title?: string
}

export default function DevmateLogoMark({ size = 'md', variant = 'default', title = 'Devmate' }: DevmateLogoMarkProps) {
  const dimension = size === 'sm' ? 28 : 36
  const src = variant === 'app' ? '/devmate-app-icon.svg' : (size === 'sm' ? '/icon.svg' : '/devmate-logo.svg')

  return (
    <div
      className="flex items-center justify-center flex-shrink-0"
      aria-label={title}
      title={title}
    >
      <Image
        src={src}
        alt={title}
        width={dimension}
        height={dimension}
        className="object-contain"
        aria-hidden="true"
      />
    </div>
  )
}

