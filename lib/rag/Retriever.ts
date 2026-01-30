import { getVectorStore } from './VectorStore'
import { EmbeddingService } from './EmbeddingService'
import { QueryType } from './QueryRouter'
import { AccessControl } from './AccessControl'
import { BM25Search } from './BM25Search'
import { WebSearchService } from './WebSearchService'
import { Reranker } from './Reranker'
import { getRAGConfig } from './config'

export interface RetrievalResult {
  assetId: string
  score: number
  content: {
    extracted_text: string
    caption: string
    metadata: any
  }
  modality: string
  source?: 'local' | 'web' // For web search results
  url?: string // For web search results
}

/**
 * Modality-aware retriever with hybrid search (vector + BM25) and web search
 */
export class Retriever {
  private vectorStore: ReturnType<typeof getVectorStore>
  private embeddingService: EmbeddingService
  private accessControl: AccessControl
  private bm25Search: BM25Search
  private webSearchService: WebSearchService
  private reranker: Reranker
  private hybridEnabled: boolean
  private vectorWeight: number
  private bm25Weight: number
  private config = getRAGConfig()

  constructor() {
    this.vectorStore = getVectorStore()
    this.embeddingService = new EmbeddingService()
    this.accessControl = new AccessControl()
    this.bm25Search = new BM25Search()
    this.webSearchService = new WebSearchService()
    this.reranker = new Reranker()
    this.hybridEnabled = process.env.HYBRID_SEARCH_ENABLED !== 'false'
    this.vectorWeight = parseFloat(process.env.VECTOR_WEIGHT || '0.7')
    this.bm25Weight = parseFloat(process.env.BM25_WEIGHT || '0.3')
  }

  /**
   * Retrieve text-based results with hybrid search (vector + BM25)
   */
  async retrieveText(
    query: string,
    userId: string,
    groupIds: string[] | undefined,
    limit: number = 5,
    domain?: string
  ): Promise<RetrievalResult[]> {
    try {
      // Get user groups if not provided
      const userGroupIds = groupIds || await this.accessControl.getUserGroups(userId)

      // Generate query embedding
      const queryEmbedding = await this.embeddingService.embedText(query)

      // Vector search (get more candidates for reranking)
      const vectorResults = await this.vectorStore.search(queryEmbedding, {
        limit: this.config.retrievalLimit, // Get more candidates
        userId,
        groupIds: userGroupIds,
        modality: 'text',
        domain, // Domain filtering
        minScore: 0.5, // Lower threshold for reranking
      })

      let finalResults: RetrievalResult[] = vectorResults

      // BM25 keyword search (if hybrid enabled)
      if (this.hybridEnabled) {
        try {
          const bm25Results = await this.retrieveBM25(query, userId, userGroupIds, this.config.retrievalLimit, domain)
          
          // Combine and re-rank
          finalResults = this.combineHybridResults(vectorResults, bm25Results, this.config.retrievalLimit)
        } catch (bm25Error: any) {
          console.warn('[Retriever] BM25 search failed, using vector only:', bm25Error.message)
          finalResults = vectorResults
        }
      }

      // Rerank results
      const rerankedResults = this.reranker.rerank(finalResults, query, {
        boostRecent: true,
        boostMetadataMatch: true,
        boostDomainMatch: true,
      })

      console.log(`[Retriever] Retrieved ${rerankedResults.length} text results (hybrid: ${this.hybridEnabled}, reranked) for query: "${query.substring(0, 50)}..."`)
      return rerankedResults.slice(0, limit)
    } catch (error: any) {
      console.error('[Retriever] Error retrieving text:', error)
      console.error('[Retriever] Error stack:', error.stack)
      return []
    }
  }

  /**
   * BM25 keyword search (chunk-aware)
   */
  private async retrieveBM25(
    query: string,
    userId: string,
    groupIds: string[],
    limit: number,
    domain?: string
  ): Promise<RetrievalResult[]> {
    try {
      // Try to get chunks first (chunk-level search is more precise)
      const { connectDB } = await import('@/lib/mongodb')
      await connectDB()
      const RAGChunk = (await import('@/models/RAGChunk')).default

      // Build query for accessible chunks
      const queryFilter: any = {
        $or: [
          { userId },
          // Note: chunks don't have groupIds directly, need to check via assets
          // For now, use userId only
        ],
      }

      // Domain filtering
      if (domain) {
        queryFilter.domain = domain
      }

      const chunks = await RAGChunk.find(queryFilter)
        .select('chunkId assetId text pageNumber sectionTitle fileName metadata')
        .limit(2000) // Limit for BM25 indexing

      if (chunks.length > 0) {
        // Index chunks for BM25 (chunk-level is more precise)
        const documents = chunks.map(chunk => ({
          id: chunk.chunkId,
          text: chunk.text,
          metadata: {
            assetId: chunk.assetId,
            pageNumber: chunk.pageNumber,
            sectionTitle: chunk.sectionTitle,
            fileName: chunk.fileName,
            ...(chunk.metadata || {}),
          },
        }))

        this.bm25Search.indexDocuments(documents)

        // Search
        const bm25Results = this.bm25Search.search(query, limit * 2) // Get more for reranking

        // Convert to RetrievalResult format
        const results: RetrievalResult[] = []
        for (const bm25Result of bm25Results) {
          const chunk = chunks.find(c => c.chunkId === bm25Result.id)
          if (chunk) {
            results.push({
              assetId: chunk.assetId,
              score: bm25Result.score,
              content: {
                extracted_text: chunk.text,
                caption: chunk.sectionTitle || '',
                metadata: {
                  filename: chunk.fileName,
                  pageNumber: chunk.pageNumber,
                  chunkId: chunk.chunkId,
                  ...(chunk.metadata || {}),
                },
              },
              modality: 'text',
            })
          }
        }

        return results
      }

      // Fallback to asset-level search if no chunks found (backward compatibility)
      console.warn('[Retriever] No chunks found, falling back to asset-level BM25 search')
      const RAGAsset = (await import('@/models/RAGAsset')).default

      const assetFilter: any = {
        status: 'completed',
        $or: [
          { userId },
          { groupIds: { $in: groupIds } },
          { groupIds: { $size: 0 } }, // Public
        ],
      }

      if (domain) {
        assetFilter.domain = domain
      }

      const assets = await RAGAsset.find(assetFilter)
        .select('assetId extractedText caption metadata')
        .limit(1000)

      const documents = assets.map(asset => ({
        id: asset.assetId,
        text: `${asset.extractedText || ''} ${asset.caption || ''}`.trim(),
        metadata: asset.metadata || {},
      }))

      this.bm25Search.indexDocuments(documents)
      const bm25Results = this.bm25Search.search(query, limit)

      const results: RetrievalResult[] = []
      for (const bm25Result of bm25Results) {
        const asset = assets.find(a => a.assetId === bm25Result.id)
        if (asset) {
          results.push({
            assetId: bm25Result.id,
            score: bm25Result.score,
            content: {
              extracted_text: asset.extractedText || '',
              caption: asset.caption || '',
              metadata: asset.metadata || {},
            },
            modality: 'text',
          })
        }
      }

      return results
    } catch (error: any) {
      console.error('[Retriever] BM25 search error:', error)
      return []
    }
  }

  /**
   * Combine vector and BM25 results with weighted scoring
   * Now chunk-aware: uses chunkId for deduplication when available
   */
  private combineHybridResults(
    vectorResults: RetrievalResult[],
    bm25Results: RetrievalResult[],
    limit: number
  ): RetrievalResult[] {
    // Create a map using chunkId if available, otherwise assetId
    const combinedMap = new Map<string, RetrievalResult & { vectorScore?: number; bm25Score?: number }>()

    // Add vector results
    for (const result of vectorResults) {
      const key = result.content.metadata?.chunkId || result.assetId
      combinedMap.set(key, {
        ...result,
        vectorScore: result.score,
      })
    }

    // Add/merge BM25 results
    for (const result of bm25Results) {
      const key = result.content.metadata?.chunkId || result.assetId
      const existing = combinedMap.get(key)
      if (existing) {
        // Merge: combine scores
        existing.bm25Score = result.score
        existing.score = (existing.vectorScore || 0) * this.vectorWeight + result.score * this.bm25Weight
        // Merge metadata (prefer chunk-level metadata)
        if (result.content.metadata?.chunkId) {
          existing.content.metadata = {
            ...existing.content.metadata,
            ...result.content.metadata,
          }
        }
      } else {
        // New result from BM25 only
        combinedMap.set(key, {
          ...result,
          bm25Score: result.score,
          score: result.score * this.bm25Weight, // Lower weight if no vector match
        })
      }
    }

    // Convert to array, sort by combined score, and limit
    return Array.from(combinedMap.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(result => ({
        assetId: result.assetId,
        score: result.score,
        content: result.content,
        modality: result.modality,
        source: result.source,
        url: result.url,
      }))
  }

  /**
   * Retrieve image-based results
   */
  async retrieveImage(
    queryImage: string, // base64 image
    userId: string,
    groupIds: string[] | undefined,
    limit: number = 5,
    domain?: string
  ): Promise<RetrievalResult[]> {
    try {
      // Get user groups if not provided
      const userGroupIds = groupIds || await this.accessControl.getUserGroups(userId)

      // Generate image embedding
      const queryEmbedding = await this.embeddingService.embedImage(queryImage)

      // Search vector store
      const results = await this.vectorStore.search(queryEmbedding, {
        limit,
        userId,
        groupIds: userGroupIds,
        modality: 'image',
        domain, // Domain filtering
        minScore: 0.6,
      })

      console.log(`[Retriever] Retrieved ${results.length} image results`)
      return results
    } catch (error: any) {
      console.error('[Retriever] Error retrieving image:', error)
      console.error('[Retriever] Error stack:', error.stack)
      return []
    }
  }

  /**
   * Retrieve mixed (text + image) results
   */
  async retrieveMixed(
    query: string,
    queryImage: string | undefined,
    userId: string,
    groupIds: string[] | undefined,
    limit: number = 5,
    domain?: string
  ): Promise<RetrievalResult[]> {
    try {
      // Get user groups if not provided
      const userGroupIds = groupIds || await this.accessControl.getUserGroups(userId)

      let queryEmbedding: number[]

      if (queryImage) {
        // Generate multimodal embedding
        queryEmbedding = await this.embeddingService.embedMultimodal(query, queryImage)
      } else {
        // Text-only embedding
        queryEmbedding = await this.embeddingService.embedText(query)
      }

      // Search across all modalities
      const results = await this.vectorStore.search(queryEmbedding, {
        limit,
        userId,
        groupIds: userGroupIds,
        domain, // Domain filtering
        minScore: 0.6,
      })

      console.log(`[Retriever] Retrieved ${results.length} mixed results`)
      return results
    } catch (error: any) {
      console.error('[Retriever] Error retrieving mixed:', error)
      console.error('[Retriever] Error stack:', error.stack)
      return []
    }
  }

  /**
   * Retrieve with web search integration
   */
  async retrieveWithWeb(
    query: string,
    userId: string,
    groupIds: string[] | undefined,
    limit: number = 5,
    domain?: string,
    includeWeb: boolean = true
  ): Promise<RetrievalResult[]> {
    const localResults = await this.retrieveText(query, userId, groupIds, limit, domain)

    // Add web search results if enabled
    if (includeWeb && this.webSearchService.isAvailable() && process.env.WEB_SEARCH_ENABLED !== 'false') {
      try {
        const webResults = await this.webSearchService.search(query, {
          maxResults: Math.min(limit, 5),
          searchDepth: 'basic',
        })

        // Embed web results and add to local results
        const webRetrievalResults: RetrievalResult[] = []
        for (const webResult of webResults) {
          // Embed web content for similarity
          const webEmbedding = await this.embeddingService.embedText(webResult.content)
          const queryEmbedding = await this.embeddingService.embedText(query)
          
          // Simple cosine similarity
          const similarity = this.cosineSimilarity(queryEmbedding, webEmbedding)
          
          if (similarity > 0.5) {
            webRetrievalResults.push({
              assetId: `web_${webResult.url}`,
              score: similarity * webResult.score,
              content: {
                extracted_text: webResult.content,
                caption: webResult.title,
                metadata: {
                  url: webResult.url,
                  source: 'web',
                },
              },
              modality: 'text',
              source: 'web',
              url: webResult.url,
            })
          }
        }

        // Merge and re-rank
        const allResults = [...localResults, ...webRetrievalResults]
        return allResults
          .sort((a, b) => b.score - a.score)
          .slice(0, limit)
      } catch (webError: any) {
        console.warn('[Retriever] Web search failed, using local only:', webError.message)
        return localResults
      }
    }

    return localResults
  }

  /**
   * Calculate cosine similarity
   */
  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0

    let dotProduct = 0
    let normA = 0
    let normB = 0

    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i]
      normA += a[i] * a[i]
      normB += b[i] * b[i]
    }

    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB))
  }

  /**
   * Retrieve based on query type
   */
  async retrieve(
    queryType: QueryType,
    query: string,
    queryImage: string | undefined,
    userId: string,
    groupIds: string[] | undefined,
    limit: number = 5,
    domain?: string,
    includeWeb: boolean = false
  ): Promise<RetrievalResult[]> {
    switch (queryType) {
      case 'text_lookup':
      case 'document_search':
        return includeWeb
          ? this.retrieveWithWeb(query, userId, groupIds, limit, domain, true)
          : this.retrieveText(query, userId, groupIds, limit, domain)
      
      case 'visual_explanation':
        if (queryImage) {
          return this.retrieveImage(queryImage, userId, groupIds, limit, domain)
        }
        return includeWeb
          ? this.retrieveWithWeb(query, userId, groupIds, limit, domain, true)
          : this.retrieveText(query, userId, groupIds, limit, domain)
      
      case 'diagram_reasoning':
        return this.retrieveText(query, userId, groupIds, limit, domain)
      
      case 'mixed':
        return this.retrieveMixed(query, queryImage, userId, groupIds, limit, domain)
      
      default:
        return includeWeb
          ? this.retrieveWithWeb(query, userId, groupIds, limit, domain, true)
          : this.retrieveText(query, userId, groupIds, limit, domain)
    }
  }
}
