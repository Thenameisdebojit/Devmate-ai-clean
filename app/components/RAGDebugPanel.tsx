'use client'

import { useState, useEffect } from 'react'
import { FiDatabase, FiSearch, FiLoader, FiCheck, FiX, FiRefreshCw } from 'react-icons/fi'
import toast from 'react-hot-toast'

interface HealthData {
  timestamp: string
  status: string
  components: {
    config?: any
    mongodb?: any
    embedding?: any
    vectorStore?: any
    assets?: any
  }
}

interface RAGDebugPanelProps {
  userRole?: 'base_user' | 'super_user' | 'admin'
}

export default function RAGDebugPanel({ userRole }: RAGDebugPanelProps) {
  const [health, setHealth] = useState<HealthData | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [testQuery, setTestQuery] = useState('')
  const [testResults, setTestResults] = useState<any[]>([])

  const isSuperUser = userRole === 'super_user' || userRole === 'admin'

  useEffect(() => {
    if (isSuperUser) {
      loadHealth()
    }
  }, [isSuperUser])

  const loadHealth = async () => {
    try {
      setIsLoading(true)
      const response = await fetch('/api/rag/health')
      if (response.ok) {
        const data = await response.json()
        setHealth(data)
      } else {
        toast.error('Failed to load health data')
      }
    } catch (error) {
      console.error('Failed to load health:', error)
      toast.error('Failed to load health data')
    } finally {
      setIsLoading(false)
    }
  }

  const testSearch = async () => {
    if (!testQuery.trim()) {
      toast.error('Please enter a test query')
      return
    }

    try {
      setIsLoading(true)
      const response = await fetch('/api/rag/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: testQuery, limit: 5 }),
      })

      if (response.ok) {
        const data = await response.json()
        setTestResults(data.results || [])
        toast.success(`Found ${data.count} results`)
      } else {
        const error = await response.json()
        toast.error(error.error || 'Search failed')
      }
    } catch (error) {
      console.error('Search test failed:', error)
      toast.error('Search test failed')
    } finally {
      setIsLoading(false)
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'healthy':
        return <FiCheck className="w-4 h-4 text-green-600" />
      case 'unhealthy':
        return <FiX className="w-4 h-4 text-red-600" />
      default:
        return <FiLoader className="w-4 h-4 animate-spin text-yellow-600" />
    }
  }

  if (!isSuperUser) {
    return null
  }

  return (
    <div className="w-full space-y-4 p-4 bg-gray-50 dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
          <FiDatabase className="w-5 h-5" />
          RAG System Debug Panel
        </h3>
        <button
          onClick={loadHealth}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-800 rounded-lg transition-colors"
        >
          <FiRefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Health Status */}
      {health && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Overall Status:</span>
            {getStatusIcon(health.status)}
            <span className={`text-sm font-medium ${
              health.status === 'healthy' ? 'text-green-600' : 
              health.status === 'degraded' ? 'text-yellow-600' : 'text-red-600'
            }`}>
              {health.status.toUpperCase()}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {Object.entries(health.components).map(([key, component]: [string, any]) => (
              <div
                key={key}
                className="p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700"
              >
                <div className="flex items-center gap-2 mb-2">
                  {getStatusIcon(component.status)}
                  <span className="text-sm font-medium text-gray-900 dark:text-white capitalize">
                    {key}
                  </span>
                </div>
                {component.error && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                    {component.error}
                  </p>
                )}
                {component.embeddingCount !== undefined && (
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    Embeddings: {component.embeddingCount}
                  </p>
                )}
                {component.total !== undefined && (
                  <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                    <p>Total: {component.total}</p>
                    <p>Completed: {component.completed || 0}</p>
                    <p>Pending: {component.pending || 0}</p>
                    <p>Errors: {component.error || 0}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Test Search */}
      <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
        <h4 className="text-sm font-medium text-gray-900 dark:text-white mb-2">
          Test Search
        </h4>
        <div className="flex gap-2">
          <input
            type="text"
            value={testQuery}
            onChange={(e) => setTestQuery(e.target.value)}
            placeholder="Enter a test query..."
            className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
          />
          <button
            onClick={testSearch}
            disabled={isLoading}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium disabled:opacity-50 transition-colors flex items-center gap-2"
          >
            <FiSearch className="w-4 h-4" />
            Test
          </button>
        </div>

        {testResults.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-gray-600 dark:text-gray-400">
              Found {testResults.length} results:
            </p>
            {testResults.map((result, idx) => (
              <div
                key={idx}
                className="p-2 bg-white dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700"
              >
                <p className="text-xs font-medium text-gray-900 dark:text-white">
                  Asset: {result.assetId}
                </p>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  Score: {result.score.toFixed(3)} | Modality: {result.modality}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
