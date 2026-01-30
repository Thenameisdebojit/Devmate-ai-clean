/**
 * RAG Configuration and Feature Flags
 */

export interface RAGConfig {
  enabled: boolean
  chunkSize: number
  chunkOverlap: number
  maxChunksPerAsset: number
  rerankTopK: number
  retrievalLimit: number
  minConfidenceScore: number
}

/**
 * Get RAG configuration from environment variables
 */
export function getRAGConfig(): RAGConfig {
  return {
    enabled: process.env.USE_RAG_GENERAL !== 'false', // Default to true
    chunkSize: parseInt(process.env.RAG_CHUNK_SIZE || '400'), // 300-500 tokens
    chunkOverlap: parseInt(process.env.RAG_CHUNK_OVERLAP || '75'), // 50-100 tokens
    maxChunksPerAsset: parseInt(process.env.RAG_MAX_CHUNKS_PER_ASSET || '1000'),
    rerankTopK: parseInt(process.env.RAG_RERANK_TOP_K || '10'),
    retrievalLimit: parseInt(process.env.RAG_RETRIEVAL_LIMIT || '20'),
    minConfidenceScore: parseFloat(process.env.RAG_MIN_CONFIDENCE || '0.6'),
  }
}

/**
 * Check if RAG is enabled for General domain
 */
export function isRAGEnabled(): boolean {
  return getRAGConfig().enabled
}
