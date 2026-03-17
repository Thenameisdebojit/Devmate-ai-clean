'use client'

import React from 'react'

interface PushpinIconProps {
  className?: string
  size?: number
}

export default function PushpinIcon({ className = '', size = 20 }: PushpinIconProps) {
  return (
    <svg
      width={size}
      height={size * 1.15}
      viewBox="0 0 20 23"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* Pushpin - tilted to the left, round flat head, slender pointed shaft */}
      <g transform="rotate(-12 10 10)">
        {/* Round flat head - circular top */}
        <circle
          cx="10"
          cy="5"
          r="4.5"
          stroke="currentColor"
          strokeWidth="1.5"
          fill="none"
          strokeLinecap="round"
        />
        {/* Shaft - slender pointed end extending downward and slightly left */}
        <path
          d="M 10 9.5 L 9 20 L 10 22.5 L 11 20 Z"
          stroke="currentColor"
          strokeWidth="1.5"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Center line connecting head to shaft */}
        <line
          x1="10"
          y1="0.5"
          x2="10"
          y2="9.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  )
}
