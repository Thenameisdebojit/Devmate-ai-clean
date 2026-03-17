'use client'

import { usePathname, useRouter } from 'next/navigation'
import { FiUser, FiSettings, FiEye, FiMail, FiCheckSquare, FiBell, FiLink2, FiKey, FiHome } from 'react-icons/fi'
import { useAuthStore } from '@/app/store/useAuthStore'

interface SettingsNavItem {
  id: string
  label: string
  icon: JSX.Element
  path: string
}

const settingsNavItems: SettingsNavItem[] = [
  { id: 'account', label: 'Account', icon: <FiUser className="w-4 h-4" />, path: '/settings/account' },
  { id: 'preferences', label: 'Preferences', icon: <FiSettings className="w-4 h-4" />, path: '/settings/preferences' },
  { id: 'personalization', label: 'Personalization', icon: <FiEye className="w-4 h-4" />, path: '/settings/personalization' },
  { id: 'assistant', label: 'Assistant', icon: <FiMail className="w-4 h-4" />, path: '/settings/assistant' },
  { id: 'shortcuts', label: 'Shortcuts', icon: <FiCheckSquare className="w-4 h-4" />, path: '/settings/shortcuts' },
  { id: 'notifications', label: 'Notifications', icon: <FiBell className="w-4 h-4" />, path: '/settings/notifications' },
  { id: 'connectors', label: 'Connectors', icon: <FiLink2 className="w-4 h-4" />, path: '/settings/connectors' },
]

const apiNavItems: SettingsNavItem[] = [
  { id: 'api', label: 'API', icon: <FiKey className="w-4 h-4" />, path: '/settings/api' },
]

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { user } = useAuthStore()

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-[#FCFCF9] dark:bg-[#1F2121]">
      {/* Left Sidebar Navigation */}
      <aside className="w-64 bg-gray-50 dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-gray-200 dark:border-gray-800">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-6 h-6 bg-[#21808d] rounded flex items-center justify-center">
              <span className="text-white text-xs font-bold">D</span>
            </div>
            <h1 className="text-lg font-semibold text-gray-900 dark:text-white">Devmate Account</h1>
          </div>
          <button
            onClick={() => router.push('/domain/general')}
            className="text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 flex items-center gap-1"
          >
            <FiHome className="w-3 h-3" />
            <span>&lt; Home</span>
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 overflow-y-auto p-2">
          <div className="mb-4">
            <h2 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide px-3 py-2">Account</h2>
            <div className="space-y-1">
              {settingsNavItems.map((item) => {
                const isActive = pathname === item.path
                return (
                  <button
                    key={item.id}
                    onClick={() => router.push(item.path)}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors ${
                      isActive
                        ? 'bg-gray-200 dark:bg-gray-800 text-gray-900 dark:text-white'
                        : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mb-4">
            <h2 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide px-3 py-2">API</h2>
            <div className="space-y-1">
              {apiNavItems.map((item) => {
                const isActive = pathname === item.path
                return (
                  <button
                    key={item.id}
                    onClick={() => router.push(item.path)}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors ${
                      isActive
                        ? 'bg-gray-200 dark:bg-gray-800 text-gray-900 dark:text-white'
                        : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        {children}
      </main>
    </div>
  )
}
