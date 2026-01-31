/**
 * Knowledge Base Retriever
 * Wraps existing VectorStore for KRE integration
 */

import { ContextChunk } from '../ContextChunk'
import { getKREConfig } from '../config'
import { getVectorStore } from '../../rag/VectorStore'
import { EmbeddingService } from '../../rag/EmbeddingService'
import { AccessControl } from '../../rag/AccessControl'

export class KnowledgeBaseRetriever {
  private vectorStore: ReturnType<typeof getVectorStore>
  private embeddingService: EmbeddingService
  private accessControl: AccessControl
  private config = getKREConfig()

  constructor() {
    this.vectorStore = getVectorStore()
    this.embeddingService = new EmbeddingService()
    this.accessControl = new AccessControl()
  }

  /**
   * Retrieve from knowledge base (user-uploaded files)
   */
  async retrieve(
    query: string,
    userId: string,
    groupIds: string[] | undefined,
    subQueries: string[] = []
  ): Promise<ContextChunk[]> {
    if (!this.config.kbSearchEnabled) {
      return []
    }

    const allChunks: ContextChunk[] = []

    try {
      // Get user groups if not provided
      const userGroupIds = groupIds || await this.accessControl.getUserGroups(userId)

      // Generate query embedding
      const queryEmbedding = await this.embeddingService.embedText(query)

      // Build search options (only include groupIds if not empty)
      // DOMAIN ISOLATION: Hardcoded to 'general' to ensure KRE only searches General domain
      // Other domains use legacy RAG system via VectorStore directly
      const searchOptions: any = {
        limit: 20, // Get more candidates
        userId,
        modality: 'text',
        domain: 'general', // Only General domain - KRE isolation
        minScore: 0.5,
      }
      
      // Only add groupIds if not empty (prevents MongoDB $in error)
      if (userGroupIds && userGroupIds.length > 0) {
        searchOptions.groupIds = userGroupIds
      }

      // Search vector store (General domain only)
      const vectorResults = await this.vectorStore.search(queryEmbedding, searchOptions)

      // Convert to ContextChunk format
      for (const result of vectorResults) {
        const metadata = result.content?.metadata || {}
        const chunkId = metadata.chunkId
        const fileName = metadata.filename || metadata.fileName || 'Unknown'
        const pageNumber = metadata.pageNumber || metadata.page

        allChunks.push(
          ContextChunk.create({
            content: result.content?.extracted_text || result.content?.caption || '',
            source: 'kb',
            confidence: result.score,
            modality: result.modality === 'pdf' ? 'pdf' : 'text',
            page: pageNumber,
            metadata: {
              fileName,
              chunkId,
              pageNumber,
              sectionTitle: metadata.sectionTitle,
            },
          })
        )
      }

      // Also search sub-queries if provided
      if (subQueries.length > 0) {
        for (const subQuery of subQueries.slice(0, 2)) {
          try {
            const subEmbedding = await this.embeddingService.embedText(subQuery)
            
            // Build search options (only include groupIds if not empty)
            const subSearchOptions: any = {
              limit: 5,
              userId,
              modality: 'text',
              domain: 'general',
              minScore: 0.5,
            }
            
            // Only add groupIds if not empty
            if (userGroupIds && userGroupIds.length > 0) {
              subSearchOptions.groupIds = userGroupIds
            }
            
            const subResults = await this.vectorStore.search(subEmbedding, subSearchOptions)

            for (const result of subResults) {
              const metadata = result.content?.metadata || {}
              const fileName = metadata.filename || metadata.fileName || 'Unknown'

              // Skip if already added (deduplicate by content similarity)
              const isDuplicate = allChunks.some(
                chunk => chunk.metadata.fileName === fileName && chunk.content.substring(0, 50) === (result.content?.extracted_text || '').substring(0, 50)
              )

              if (!isDuplicate) {
                allChunks.push(
                  ContextChunk.create({
                    content: result.content?.extracted_text || result.content?.caption || '',
                    source: 'kb',
                    confidence: result.score * 0.8, // Slightly lower confidence for sub-query results
                    modality: result.modality === 'pdf' ? 'pdf' : 'text',
                    page: metadata.pageNumber || metadata.page,
                    metadata: {
                      fileName,
                      chunkId: metadata.chunkId,
                      pageNumber: metadata.pageNumber || metadata.page,
                    },
                  })
                )
              }
            }
          } catch (error: any) {
            console.warn('[KnowledgeBaseRetriever] Sub-query search failed:', error.message)
          }
        }
      }

      console.log(`[KnowledgeBaseRetriever] Retrieved ${allChunks.length} chunks from knowledge base`)
      return allChunks
    } catch (error: any) {
      console.error('[KnowledgeBaseRetriever] Retrieval error:', error)
      return []
    }
  }
}
