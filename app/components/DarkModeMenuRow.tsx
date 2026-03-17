'use client'

import { useTheme } from './ThemeProvider'

/**
 * A single row for account menus: "Dark mode" label with an on/off toggle.
 * Use in GeneralNavRail and Sidebar profile dropdowns.
 */
export default function DarkModeMenuRow() {
  const { resolvedTheme, setTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'

  const toggle = () => {
    setTheme(isDark ? 'light' : 'dark')
  }

  return (
    <div
      className="flex items-center justify-between gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
      role="row"
    >
      <span>Dark mode</span>
      <button
        type="button"
        role="switch"
        aria-checked={isDark}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          toggle()
        }}
        className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#21808d] focus:ring-offset-2 ${
          isDark ? 'bg-[#21808d]' : 'bg-gray-200 dark:bg-gray-600'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition-transform ${
            isDark ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  )
}
