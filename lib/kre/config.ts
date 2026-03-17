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
  // Memory flags
  memoryEnabled: boolean
  queryMemoryTTL: number // days
  contextMemoryTTL: number // days
  queryReuseThreshold: number
  contextEnrichmentThreshold: number
  // vLLM flags
  vllmEnabled: boolean
  vllmUrl: string
  vllmModel: string
  vllmTimeout: number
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
    // Memory configuration
    memoryEnabled: process.env.KRE_MEMORY_ENABLED !== 'false', // Default enabled
    queryMemoryTTL: parseInt(process.env.KRE_QUERY_MEMORY_TTL || '30'), // 30 days
    contextMemoryTTL: parseInt(process.env.KRE_CONTEXT_MEMORY_TTL || '90'), // 90 days
    queryReuseThreshold: parseFloat(process.env.KRE_QUERY_REUSE_THRESHOLD || '0.8'),
    contextEnrichmentThreshold: parseFloat(process.env.KRE_CONTEXT_ENRICHMENT_THRESHOLD || '0.6'),
    // vLLM configuration
    vllmEnabled: process.env.VLLM_ENABLED === 'true',
    vllmUrl: process.env.VLLM_URL || 'http://localhost:8000',
    vllmModel: process.env.VLLM_MODEL || 'meta-llama/Llama-3.3-70B-Instruct',
    vllmTimeout: parseInt(process.env.VLLM_TIMEOUT || '30000'),
  }
}

/**
 * Check if KRE is enabled
 */
export function isKREEnabled(): boolean {
  return getKREConfig().enabled
}
