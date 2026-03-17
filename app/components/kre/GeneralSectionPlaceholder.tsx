'use client'

interface GeneralSectionPlaceholderProps {
  sectionName: string
}

export default function GeneralSectionPlaceholder({ sectionName }: GeneralSectionPlaceholderProps) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] px-4 text-center">
      <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-2">
        {sectionName}
      </h2>
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Coming soon. We are building this experience.
      </p>
    </div>
  )
}
