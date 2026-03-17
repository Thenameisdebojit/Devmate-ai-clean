/**
 * Links View Component
 * Displays web search results in Perplexity-style format
 */

'use client'

import { ContextChunk } from '@/lib/kre/types'
import { Citation } from '@/lib/kre/context/types'
import { motion } from 'framer-motion'

export interface LinkResult {
  title: string
  url: string
  snippet: string
  domain: string
  source: 'web' | 'kb' | 'workspace'
  thumbnail?: string
  publishedAt?: Date
  confidence: number
}

interface LinksViewProps {
  links: LinkResult[]
  query: string
}

function getDomainIcon(domain: string): JSX.Element {
  const domainLower = domain.toLowerCase()
  
  // Special domain icons
  if (domainLower.includes('reddit')) {
    return (
      <div className="w-5 h-5 rounded bg-orange-500 flex items-center justify-center">
        <span className="text-white text-xs font-bold">r</span>
      </div>
    )
  }
  
  if (domainLower.includes('arxiv')) {
    return (
      <div className="w-5 h-5 rounded bg-red-600 flex items-center justify-center">
        <span className="text-white text-xs font-bold">X</span>
      </div>
    )
  }
  
  if (domainLower.includes('github')) {
    return (
      <div className="w-5 h-5 rounded bg-gray-800 dark:bg-gray-200 flex items-center justify-center">
        <svg className="w-4 h-4 text-white dark:text-gray-800" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
        </svg>
      </div>
    )
  }
  
  if (domainLower.includes('wikipedia')) {
    return (
      <div className="w-5 h-5 rounded bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
        <span className="text-gray-600 dark:text-gray-300 text-xs font-bold">W</span>
      </div>
    )
  }
  
  // Default globe icon
  return (
    <svg className="w-5 h-5 text-gray-500 dark:text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"
      />
    </svg>
  )
}

function formatDomain(url: string): string {
  try {
    const urlObj = new URL(url)
    let hostname = urlObj.hostname.replace('www.', '')
    // Remove common TLDs for cleaner display
    hostname = hostname.replace(/\.(com|org|net|edu|gov|io|ai|co)$/i, '')
    return hostname
  } catch {
    return url
  }
}

export default function LinksView({ links, query }: LinksViewProps) {
  if (links.length === 0) {
    return (
      <div className="py-12 text-center">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
          <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-5.656-5.657l1.102-1.101m0 0l4-4m-4 4l4 4m5.656-8.485l-4-4a4 4 0 00-5.656 5.656l4 4a4 4 0 005.656-5.656z"
            />
          </svg>
        </div>
        <p className="text-gray-600 dark:text-gray-400">No links found for this query</p>
      </div>
    )
  }

  // Group links by source
  const webLinks = links.filter(l => l.source === 'web')
  const kbLinks = links.filter(l => l.source === 'kb')
  const workspaceLinks = links.filter(l => l.source === 'workspace')

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">
          Search results for: <span className="text-[#21808d] dark:text-[#21808d]">{query}</span>
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {links.length} {links.length === 1 ? 'result' : 'results'} found
        </p>
      </div>

      {/* Web Links */}
      {webLinks.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 uppercase tracking-wide">
            Web Sources ({webLinks.length})
          </h3>
          {webLinks.map((link, index) => (
            <motion.a
              key={index}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className="block p-3 sm:p-4 bg-white dark:bg-[#2A2C2C] rounded-xl sm:rounded-2xl border border-gray-200/50 dark:border-gray-700/50 hover:border-[#21808d]/30 dark:hover:border-[#21808d]/30 hover:shadow-sm transition-all group"
            >
              <div className="flex items-start gap-2 sm:gap-3">
                {/* Domain Icon */}
                <div className="flex-shrink-0 mt-0.5">
                  {getDomainIcon(link.domain)}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  {/* Title */}
                  <h4 className="text-sm sm:text-base font-semibold text-gray-900 dark:text-white group-hover:text-[#21808d] dark:group-hover:text-[#21808d] mb-1 line-clamp-2 transition-colors">
                    {link.title}
                  </h4>

                  {/* URL */}
                  <p className="text-xs sm:text-[13px] text-gray-500 dark:text-gray-400 mb-2 truncate">
                    {link.url}
                  </p>

                  {/* Snippet */}
                  <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 line-clamp-2">
                    {link.snippet}
                  </p>

                  {/* Metadata */}
                  <div className="flex items-center gap-3 mt-2 text-xs text-gray-500 dark:text-gray-500">
                    <span className="capitalize">{formatDomain(link.domain)}</span>
                    {link.publishedAt && (
                      <>
                        <span>•</span>
                        <span>{new Date(link.publishedAt).toLocaleDateString()}</span>
                      </>
                    )}
                  </div>
                </div>

                {/* External Link Icon */}
                <svg
                  className="w-5 h-5 text-gray-400 group-hover:text-[#21808d] dark:group-hover:text-[#21808d] flex-shrink-0 mt-0.5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                  />
                </svg>
              </div>
            </motion.a>
          ))}
        </div>
      )}

      {/* Knowledge Base Links */}
      {kbLinks.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 uppercase tracking-wide">
            Knowledge Base ({kbLinks.length})
          </h3>
          {kbLinks.map((link, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: (webLinks.length + index) * 0.05 }}
              className="block p-4 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700"
            >
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 mt-0.5">
                  <svg className="w-5 h-5 text-[#21808d] dark:text-[#21808d]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-base font-medium text-gray-900 dark:text-white mb-1">
                    {link.title}
                  </h4>
                  <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-2">
                    {link.snippet}
                  </p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Workspace Links */}
      {workspaceLinks.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 uppercase tracking-wide">
            Workspace ({workspaceLinks.length})
          </h3>
          {workspaceLinks.map((link, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: (webLinks.length + kbLinks.length + index) * 0.05 }}
              className="block p-4 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700"
            >
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 mt-0.5">
                  <svg className="w-5 h-5 text-purple-600 dark:text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
                    />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-base font-medium text-gray-900 dark:text-white mb-1">
                    {link.title}
                  </h4>
                  <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-2">
                    {link.snippet}
                  </p>
                  {link.url && (
                    <p className="text-xs text-gray-500 dark:text-gray-500 mt-1 font-mono">
                      {link.url}
                    </p>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Extract and format web links from chunks and citations
 */
export function extractWebLinks(
  chunks: ContextChunk[],
  citations?: Citation[]
): LinkResult[] {
  const links: LinkResult[] = []
  const seenUrls = new Set<string>()

  // Process chunks
  for (const chunk of chunks) {
    if (!chunk.url || seenUrls.has(chunk.url)) continue
    seenUrls.add(chunk.url)

    const domain = chunk.metadata?.domain || extractDomainFromUrl(chunk.url)
    const title = chunk.metadata?.fileName || extractTitleFromUrl(chunk.url) || 'Untitled'
    const snippet = chunk.content.substring(0, 200).trim()

    links.push({
      title,
      url: chunk.url,
      snippet: snippet || 'No description available',
      domain,
      source: chunk.source === 'image' ? 'kb' : chunk.source,
      publishedAt: chunk.metadata?.publishedAt,
      confidence: chunk.confidence,
    })
  }

  // Process citations (may have additional metadata)
  if (citations) {
    for (const citation of citations) {
      if (!citation.url || seenUrls.has(citation.url)) continue
      seenUrls.add(citation.url)

      const domain = extractDomainFromUrl(citation.url)
      const title = citation.fileName || extractTitleFromUrl(citation.url) || 'Untitled'

      links.push({
        title,
        url: citation.url,
        snippet: citation.snippet || 'No description available',
        domain,
        source: citation.source === 'image' ? 'kb' : citation.source,
        confidence: citation.confidence,
      })
    }
  }

  // Sort by confidence (highest first)
  return links.sort((a, b) => b.confidence - a.confidence)
}

function extractDomainFromUrl(url: string): string {
  try {
    const urlObj = new URL(url)
    return urlObj.hostname.replace('www.', '')
  } catch {
    return url
  }
}

function extractTitleFromUrl(url: string): string | null {
  try {
    const urlObj = new URL(url)
    const pathParts = urlObj.pathname.split('/').filter(Boolean)
    if (pathParts.length > 0) {
      return pathParts[pathParts.length - 1].replace(/[-_]/g, ' ')
    }
  } catch {
    // Ignore
  }
  return null
}
