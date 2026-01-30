/**
 * KRE Configuration and Feature Flags
 */

export interface KREConfig {
  enabled: boolean
  cacheTTL: number // seconds
  timeout: number // milliseconds per retriever
  maxChunks: number
  webSearchEnabled: boolean
  kbSearchEnabled: boolean
  workspaceSearchEnabled: boolean
  imageSearchEnabled: boolean
  // Provider flags
  tavilyEnabled: boolean
  braveEnabled: boolean
  arxivEnabled: boolean
  bingEnabled: boolean
  googleVisionEnabled: boolean
}

/**
 * Get KRE configuration from environment variables
 */
export function getKREConfig(): KREConfig {
  return {
    enabled: process.env.KRE_ENABLED !== 'false',
    cacheTTL: parseInt(process.env.KRE_CACHE_TTL || '300'), // 5 minutes
    timeout: parseInt(process.env.KRE_TIMEOUT || '10000'), // 10 seconds
    maxChunks: parseInt(process.env.KRE_MAX_CHUNKS || '10'),
    webSearchEnabled: process.env.KRE_WEB_SEARCH_ENABLED !== 'false',
    kbSearchEnabled: process.env.KRE_KB_SEARCH_ENABLED !== 'false',
    workspaceSearchEnabled: process.env.KRE_WORKSPACE_SEARCH_ENABLED !== 'false',
    imageSearchEnabled: process.env.KRE_IMAGE_SEARCH_ENABLED !== 'false',
    // Provider flags
    tavilyEnabled: !!process.env.TAVILY_API_KEY,
    braveEnabled: !!process.env.BRAVE_API_KEY,
    arxivEnabled: process.env.ARXIV_ENABLED !== 'false',
    bingEnabled: !!process.env.BING_SEARCH_API_KEY,
    googleVisionEnabled: !!process.env.GOOGLE_VISION_API_KEY,
  }
}

/**
 * Check if KRE is enabled
 */
export function isKREEnabled(): boolean {
  return getKREConfig().enabled
}
