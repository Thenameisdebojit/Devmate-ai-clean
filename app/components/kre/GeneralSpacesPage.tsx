'use client'

import { useState } from 'react'
import { FiFolder, FiGrid, FiPlus } from 'react-icons/fi'

const MOCK_MY_SPACES = [
  { id: '1', name: 'New Space', date: 'Oct 31, 2025', private: true },
  { id: '2', name: 'New Space', date: 'Nov 2, 2025', private: true },
  { id: '3', name: 'New Space', date: 'Nov 5, 2025', private: true },
]

const MOCK_EXAMPLES = [
  { id: 'e1', name: 'Perplexity Support', date: '25 min ago', icon: 'pink' },
  { id: 'e2', name: 'What would Buffet say?', date: '1 hr ago', icon: 'green' },
  { id: 'e3', name: 'LLM Research', date: '2 hr ago', icon: 'gold' },
]

export default function GeneralSpacesPage() {
  const [showNewSpace, setShowNewSpace] = useState(false)

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#FCFCF9] dark:bg-[#1F2121]">
      <div className="flex-shrink-0 px-4 sm:px-6 py-4 border-b border-gray-200/60 dark:border-gray-800/60">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
            Spaces
          </h1>
          <div className="flex items-center gap-2">
            <button className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors">
              <FiGrid className="w-4 h-4" />
              Templates
            </button>
            <button
              onClick={() => setShowNewSpace(true)}
              className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-white bg-gray-800 dark:bg-gray-700 hover:bg-gray-700 dark:hover:bg-gray-600 rounded-lg transition-colors"
            >
              <FiPlus className="w-4 h-4" />
              New Space
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <section className="mb-8">
          <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-3">
            My Spaces
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {MOCK_MY_SPACES.map((space) => (
              <button
                key={space.id}
                className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50 hover:border-gray-300 dark:hover:border-gray-600 text-left transition-colors"
              >
                <FiFolder className="w-8 h-8 text-gray-400 dark:text-gray-500 mb-2" />
                <p className="font-medium text-gray-900 dark:text-gray-100">
                  {space.name}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  {space.date}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 flex items-center gap-1">
                  <span className="inline-block w-3 h-3 rounded-sm border border-gray-400" />
                  Private
                </p>
              </button>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-3">
            Examples
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {MOCK_EXAMPLES.map((ex) => (
              <button
                key={ex.id}
                className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50 hover:border-gray-300 dark:hover:border-gray-600 text-left transition-colors"
              >
                <div
                  className={`w-8 h-8 rounded-lg mb-2 flex items-center justify-center text-white text-sm font-medium ${
                    ex.icon === 'pink'
                      ? 'bg-pink-500'
                      : ex.icon === 'green'
                        ? 'bg-green-600'
                        : 'bg-amber-500'
                  }`}
                >
                  {ex.name.charAt(0)}
                </div>
                <p className="font-medium text-gray-900 dark:text-gray-100">
                  {ex.name}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  {ex.date}
                </p>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
