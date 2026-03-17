'use client'

import { useState, useEffect } from 'react'

type ConnectorId =
  | 'google_drive'
  | 'gmail_calendar'
  | 'onedrive'
  | 'sharepoint'
  | 'dropbox'
  | 'box'
  | 'outlook'
  | 'linear'
  | 'notion'
  | 'github'
  | 'asana'
  | 'slack'
  | 'jira'
  | 'confluence'
  | 'microsoft_teams'

interface ConnectorDef {
  id: ConnectorId
  name: string
  description: string
  icon: React.ReactNode
}

const connectors: ConnectorDef[] = [
  {
    id: 'google_drive',
    name: 'Google Drive',
    description: 'Get in-depth answers from your Google Drive content.',
    icon: (
      <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor">
        <path d="M7.71 3.5L1.15 15l3.42 5.91L12 15.77l-1.12-1.95-3.42 5.92L3.27 15l5.56-9.61L7.71 3.5zm9.58 0L12.85 15l1.12 1.95 3.42-5.92L20.73 15l-5.56 9.61L16.29 20.5 22.85 15 7.71 3.5z" />
      </svg>
    ),
  },
  {
    id: 'gmail_calendar',
    name: 'Gmail with Calendar',
    description: 'Search, create, and manage your emails and calendar events.',
    icon: (
      <svg className="w-6 h-6 text-red-500" viewBox="0 0 24 24" fill="currentColor">
        <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
      </svg>
    ),
  },
  {
    id: 'onedrive',
    name: 'OneDrive',
    description: 'Get in-depth answers from your OneDrive content.',
    icon: (
      <svg className="w-6 h-6 text-[#0078d4]" viewBox="0 0 24 24" fill="currentColor">
        <path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z" />
      </svg>
    ),
  },
  {
    id: 'sharepoint',
    name: 'SharePoint',
    description: 'Get in-depth answers from your SharePoint content.',
    icon: (
      <svg className="w-6 h-6 text-[#0078d4]" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2L2 7v10l10 5 10-5V7L12 2zm0 2.18l6.9 3.45v6.9L12 17.82l-6.9-3.45v-6.9L12 4.18z" />
      </svg>
    ),
  },
  {
    id: 'dropbox',
    name: 'Dropbox',
    description: 'Get in-depth answers from your Dropbox content.',
    icon: (
      <svg className="w-6 h-6 text-[#0061ff]" viewBox="0 0 24 24" fill="currentColor">
        <path d="M6 2L2 7l4 5h4V2H6zm8 0v10h4l4-5-4-5h-4zm-6 12v8l6 2v-8l-6-2z" />
      </svg>
    ),
  },
  {
    id: 'box',
    name: 'Box',
    description: 'Get in-depth answers from your Box content.',
    icon: (
      <svg className="w-6 h-6 text-[#0061d5]" viewBox="0 0 24 24" fill="currentColor">
        <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" />
      </svg>
    ),
  },
  {
    id: 'outlook',
    name: 'Outlook',
    description: 'Search your emails and calendar events.',
    icon: (
      <svg className="w-6 h-6 text-[#0078d4]" viewBox="0 0 24 24" fill="currentColor">
        <path d="M7.88 12.04q0 .45-.12.86-.12.42-.36.78-.24.36-.6.6-.36.24-.84.36t-.96.12q-.6 0-1.14-.18-.54-.18-.96-.54-.42-.36-.66-.9-.24-.54-.24-1.2 0-.66.27-1.2.27-.54.72-.9.45-.36 1.02-.57.57-.21 1.2-.21.63 0 1.17.21.54.21.96.57.42.36.66.9.24.54.24 1.2zm16.12 0q0 .45-.12.86-.12.42-.36.78-.24.36-.6.6-.36.24-.84.36t-.96.12q-.6 0-1.14-.18-.54-.18-.96-.54-.42-.36-.66-.9-.24-.54-.24-1.2 0-.66.27-1.2.27-.54.72-.9.45-.36 1.02-.57.57-.21 1.2-.21.63 0 1.17.21.54.21.96.57.42.36.66.9.24.54.24 1.2zM24 12c0 6.63-5.37 12-12 12S0 18.63 0 12 5.37 0 12 0s12 5.37 12 12z" />
      </svg>
    ),
  },
  {
    id: 'linear',
    name: 'Linear',
    description: 'Plan and track projects, issues, and team workflows in Linear.',
    icon: (
      <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor">
        <path d="M3 3h18v18H3V3zm2 2v14h14V5H5zm2 2h10v2H7V7zm0 4h10v2H7v-2zm0 4h6v2H7v-2z" />
      </svg>
    ),
  },
  {
    id: 'notion',
    name: 'Notion',
    description: 'Search and create content on your Notion pages.',
    icon: (
      <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor">
        <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.98-.56-1.68-.56H4.46c-.747 0-1.026.28-1.68.746L.28 4.9c-.14.14-.14.326 0 .42l4.18 3.088zM2.1 7.16v13.2c0 .746.28 1.12.746 1.12h15.96c.56 0 .84-.373.84-1.12V7.16H2.1z" />
      </svg>
    ),
  },
  {
    id: 'github',
    name: 'GitHub',
    description: 'Search and integrate with your GitHub repositories.',
    icon: (
      <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
      </svg>
    ),
  },
  {
    id: 'asana',
    name: 'Asana',
    description: 'Manage tasks and projects from Asana.',
    icon: (
      <svg className="w-6 h-6 text-[#f06a6a]" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm3.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z" />
      </svg>
    ),
  },
  {
    id: 'slack',
    name: 'Slack',
    description: 'Search and take action across your Slack workspace.',
    icon: (
      <svg className="w-6 h-6" viewBox="0 0 24 24">
        <path fill="#E01E5A" d="M5.042 15.165a2.528 2.528 0 01-2.52 2.523A2.528 2.528 0 010 15.165a2.527 2.527 0 012.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 012.521-2.52 2.527 2.527 0 012.521 2.52v6.313A2.528 2.528 0 018.834 24a2.528 2.528 0 01-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 01-2.521-2.52A2.528 2.528 0 018.834 0a2.528 2.528 0 012.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 012.521 2.521 2.528 2.528 0 01-2.521 2.521H2.522A2.528 2.528 0 010 8.834a2.528 2.528 0 012.522-2.521h6.312zM18.956 8.834a2.528 2.528 0 012.522-2.521A2.528 2.528 0 0124 8.834a2.528 2.528 0 01-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 01-2.521 2.521 2.528 2.528 0 01-2.521-2.521V2.522A2.528 2.528 0 0115.167 0a2.528 2.528 0 012.521 2.522v6.312zM15.167 18.956a2.528 2.528 0 012.521 2.522A2.528 2.528 0 0115.167 24a2.527 2.527 0 01-2.521-2.522v-2.522h2.521zM15.167 17.688a2.527 2.527 0 01-2.521-2.521 2.526 2.526 0 012.521-2.521h6.313A2.527 2.527 0 0124 15.167a2.528 2.528 0 01-2.522 2.521h-6.311z" />
      </svg>
    ),
  },
  {
    id: 'jira',
    name: 'Jira',
    description: 'Track issues and projects from Jira.',
    icon: (
      <svg className="w-6 h-6 text-[#0052cc]" viewBox="0 0 24 24" fill="currentColor">
        <path d="M11.571 11.513H0a5.218 5.218 0 003.854-1.258l2.727-2.727A5.218 5.218 0 008.57 5.218V0h3.001v11.513zm12.428 0H12.57V0h3.001v5.218a5.218 5.218 0 001.989 4.09l2.727 2.727a5.218 5.218 0 003.854 1.258h-.001zM8.57 12.487h3.001V24H8.57V12.487zm3.857 0h3.001V24h-3.001V12.487z" />
      </svg>
    ),
  },
  {
    id: 'confluence',
    name: 'Confluence',
    description: 'Search and create content from Confluence.',
    icon: (
      <svg className="w-6 h-6 text-[#172b4d]" viewBox="0 0 24 24" fill="currentColor">
        <path d="M.87 18.257c-.248.382-.53.875-.763 1.245a.764.764 0 00.255 1.04l4.965 3.054a.764.764 0 001.058-.26c.199-.332.454-.763.733-1.221 1.967-3.247 3.945-2.853 7.508-1.146l4.957 2.325a.764.764 0 001.028-.382l2.364-5.348a.764.764 0 00-.382-1.027l-5.93-2.778c-.735-.345-1.498-.688-2.28-1.03-2.707-1.191-5.487-2.492-8.256-3.696C2.92 5.771 1.693 4.152.87 2.882a.764.764 0 01.255-1.04L6.09-.212a.764.764 0 011.058.26c.199.332.454.763.733 1.221 1.967 3.247 3.945 2.853 7.508 1.146l4.957-2.325a.764.764 0 011.028.382l2.364 5.348a.764.764 0 01-.382 1.027l-5.93 2.778c-.735.345-1.498.688-2.28 1.03-2.707 1.191-5.487 2.492-8.256 3.696-.856.382-1.593.875-2.294 1.406z" />
      </svg>
    ),
  },
  {
    id: 'microsoft_teams',
    name: 'Microsoft Teams',
    description: 'Search and collaborate with Microsoft Teams.',
    icon: (
      <svg className="w-6 h-6 text-[#6264a7]" viewBox="0 0 24 24" fill="currentColor">
        <path d="M20.625 8.07a2.5 2.5 0 00-2.5-2.5h-2.5v2.5h2.5v2.5h-2.5v2.5h2.5a2.5 2.5 0 002.5-2.5v-2.5zm-5 0a2.5 2.5 0 00-2.5-2.5h-5v7.5h2.5v-2.5h2.5a2.5 2.5 0 002.5-2.5v-2.5zm-2.5 2.5h-2.5v-2.5h2.5v2.5zM2.5 10.57h5v7.5H5v-2.5H2.5v-5zm2.5-5a2.5 2.5 0 00-2.5 2.5v2.5h5v-5h-2.5z" />
      </svg>
    ),
  },
]

type TabId = 'all' | 'connected' | 'available'

export default function ConnectorsPage() {
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<TabId>('all')
  const [connectedIds, setConnectedIds] = useState<Set<ConnectorId>>(new Set())

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch('/api/integrations/status')
        if (!res.ok || cancelled) return
        const data = await res.json()
        const status = data?.status ?? {}
        const next = new Set<ConnectorId>()
        if (status.google_drive?.connected) next.add('google_drive')
        if (status.dropbox?.connected) next.add('dropbox')
        if (!cancelled) setConnectedIds(next)
      } catch (_) {}
    }
    load()
    return () => { cancelled = true }
  }, [])

  const filtered = connectors.filter((c) => {
    const q = search.trim().toLowerCase()
    if (q) {
      const match = c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q)
      if (!match) return false
    }
    if (tab === 'connected') return connectedIds.has(c.id)
    if (tab === 'available') return !connectedIds.has(c.id)
    return true
  })

  const tabs: { id: TabId; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'connected', label: 'Connected' },
    { id: 'available', label: 'Available' },
  ]

  return (
    <div className="max-w-4xl mx-auto p-8">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">Connectors</h1>
      <p className="text-gray-600 dark:text-gray-400 mb-6">
        Connect your tools to Devmate to search across them and take action. Your permissions are always respected.
      </p>

      <div className="mb-6 flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </span>
          <input
            type="search"
            placeholder="Search connectors"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#21808d] focus:border-transparent"
          />
        </div>
        <div className="flex rounded-lg border border-gray-200 dark:border-gray-700 p-1 bg-gray-50 dark:bg-gray-800/50">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                tab === t.id
                  ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-gray-500 dark:text-gray-400">
            No connectors match your search.
          </div>
        ) : (
          filtered.map((connector) => (
            <div
              key={connector.id}
              className="flex items-center gap-4 p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-gray-300 dark:hover:border-gray-600 transition-colors"
            >
              <div className="flex-shrink-0 w-10 h-10 flex items-center justify-center text-gray-600 dark:text-gray-300">
                {connector.icon}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{connector.name}</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{connector.description}</p>
              </div>
              <div className="flex-shrink-0">
                {connector.id === 'google_drive' || connector.id === 'dropbox' ? (
                  connectedIds.has(connector.id) ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-[#21808d] dark:text-[#21808d]">Connected</span>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const path = connector.id === 'google_drive' ? '/api/integrations/google-drive/disconnect' : '/api/integrations/dropbox/disconnect'
                            const res = await fetch(path, { method: 'POST' })
                            if (res.ok) {
                              setConnectedIds((prev) => {
                                const next = new Set(prev)
                                next.delete(connector.id)
                                return next
                              })
                            }
                          } catch (_) {}
                        }}
                        className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
                      >
                        Disconnect
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const path = connector.id === 'google_drive' ? '/api/integrations/google-drive/auth' : '/api/integrations/dropbox/auth'
                          const res = await fetch(path)
                          const data = await res.json()
                          if (res.ok && data.authUrl) window.location.href = data.authUrl
                        } catch (_) {}
                      }}
                      className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                    >
                      Enable
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    disabled
                    className="px-4 py-2 text-sm font-medium text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 rounded-lg cursor-not-allowed"
                  >
                    Coming soon
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
