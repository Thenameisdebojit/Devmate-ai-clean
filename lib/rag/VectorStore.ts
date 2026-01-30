import mongoose from 'mongoose'

/**
 * MongoDB Atlas Vector Store wrapper
 * Manages embeddings in MongoDB with vector search capabilities
 */
export class VectorStore {
  private collection: mongoose.Collection

  constructor() {
    // Collection will be initialized when connected
    this.collection = {} as mongoose.Collection
  }

  /**
   * Initialize the vector store (ensure collection exists)
   */
  async initialize() {
    try {
      const { connectDB } = await import('@/lib/mongodb')
      await connectDB()

      // Get MongoDB connection
      const mongoose = await import('mongoose')
      const db = mongoose.default.connection.db
      if (!db) {
        throw new Error('MongoDB connection not available')
      }

      this.collection = db.collection('rag_embeddings')

      // Create indexes if they don't exist (with error handling)
      try {
        await this.collection.createIndex({ assetId: 1 })
        await this.collection.createIndex({ chunkId: 1 }, { unique: true, sparse: true }) // Sparse for backward compatibility
        await this.collection.createIndex({ userId: 1 })
        await this.collection.createIndex({ groupIds: 1 })
        await this.collection.createIndex({ modality: 1 })
        await this.collection.createIndex({ domain: 1 }) // Domain index for efficient filtering
        await this.collection.createIndex({ createdAt: -1 })
        await this.collection.createIndex({ fileName: 1 }) // For chunk-level search
        console.log('[VectorStore] Indexes created/verified successfully')
      } catch (indexError: any) {
        // Indexes might already exist, which is fine
        if (!indexError.message?.includes('already exists')) {
          console.warn('[VectorStore] Index creation warning:', indexError.message)
        }
      }

      // Note: Vector search index must be created in MongoDB Atlas UI
      // Index name: rag_embeddings_index (or from VECTOR_SEARCH_INDEX_NAME env var)
      // Fields: embedding (vector, dimension: 768, similarity: cosine)
    } catch (error: any) {
      console.error('[VectorStore] Initialization error:', error)
      throw new Error(`Failed to initialize vector store: ${error.message}`)
    }
  }

  /**
   * Store an embedding
   */
  async storeEmbedding(data: {
    assetId: string
    embedding: number[]
    modality: 'text' | 'image' | 'pdf'
    source: string
    userId: string
    groupIds: string[]
    domain?: string // Domain field for isolation
    content: {
      extracted_text: string
      caption: string
      metadata: any
    }
  }): Promise<void> {
    try {
      await this.initialize()

      // Validate embedding
      if (!data.embedding || !Array.isArray(data.embedding) || data.embedding.length === 0) {
        throw new Error('Invalid embedding: must be a non-empty array')
      }

      const document = {
        assetId: data.assetId,
        embedding: data.embedding,
        modality: data.modality,
        source: data.source,
        userId: data.userId,
        groupIds: data.groupIds || [],
        domain: data.domain || 'general', // Store domain with default 'general'
        content: data.content,
        createdAt: new Date(),
      }

      // Upsert (update if exists, insert if not)
      const result = await this.collection.updateOne(
        { assetId: data.assetId },
        { $set: document },
        { upsert: true }
      )

      console.log(`[VectorStore] Stored embedding for asset ${data.assetId} (${data.embedding.length} dimensions, domain: ${document.domain})`)
    } catch (error: any) {
      console.error(`[VectorStore] Error storing embedding for asset ${data.assetId}:`, error)
      throw new Error(`Failed to store embedding: ${error.message}`)
    }
  }

  /**
   * Search for similar embeddings using MongoDB Atlas Vector Search
   */
  async search(
    queryEmbedding: number[],
    options: {
      limit?: number
      userId?: string
      groupIds?: string[]
      modality?: 'text' | 'image' | 'pdf'
      domain?: string
      minScore?: number
    } = {}
  ): Promise<Array<{
    assetId: string
    score: number
    content: any
    modality: string
  }>> {
    await this.initialize()

    const limit = options.limit || 10
    const minScore = options.minScore || 0.7

    // Build filter for access control and domain
    const filter: any = {}
    
    if (options.userId) {
      const orConditions: any[] = [
        { userId: options.userId },
        { groupIds: { $size: 0 } }, // Public assets
      ]
      
      // Only add groupIds filter if not empty (MongoDB doesn't allow $in with empty array)
      if (options.groupIds && options.groupIds.length > 0) {
        orConditions.push({ groupIds: { $in: options.groupIds } })
      }
      
      filter.$or = orConditions
    }
    if (options.modality) {
      filter.modality = options.modality
    }
    // Domain filtering - critical for isolation (with backward compatibility)
    if (options.domain) {
      // Include embeddings with matching domain OR embeddings without domain field (backward compatibility)
      const domainCondition = {
        $or: [
          { domain: options.domain },
          { domain: { $exists: false } }, // Include old embeddings without domain
        ],
      }
      
      // If we already have other conditions, combine with $and
      if (Object.keys(filter).length > 0) {
        const existingFilter = { ...filter }
        filter.$and = [
          existingFilter,
          domainCondition,
        ]
        // Remove the original keys since they're now in $and
        Object.keys(existingFilter).forEach(key => delete filter[key])
      } else {
        // If filter is empty, just use the domain condition
        Object.assign(filter, domainCondition)
      }
    }

    // MongoDB Atlas Vector Search aggregation pipeline
    const pipeline = [
      {
        $vectorSearch: {
          index: process.env.VECTOR_SEARCH_INDEX_NAME || 'rag_embeddings_index',
          path: 'embedding',
          queryVector: queryEmbedding,
          numCandidates: limit * 10, // Search more candidates for better results
          limit: limit,
          filter: Object.keys(filter).length > 0 ? filter : undefined,
        },
      },
      {
        $addFields: {
          score: { $meta: 'vectorSearchScore' },
        },
      },
      {
        $match: {
          score: { $gte: minScore },
        },
      },
      {
        $project: {
          assetId: 1,
          chunkId: 1, // Include chunkId if available
          score: 1,
          content: 1,
          modality: 1,
          source: 1,
          text: 1, // Chunk text
          pageNumber: 1, // Chunk page number
          sectionTitle: 1, // Chunk section
          fileName: 1, // Chunk file name
        },
      },
    ]

    try {
      // Validate query embedding
      if (!queryEmbedding || !Array.isArray(queryEmbedding) || queryEmbedding.length === 0) {
        throw new Error('Invalid query embedding')
      }

      const results = await this.collection.aggregate(pipeline).toArray()
      const mappedResults = results.map((doc: any) => {
        // Handle both chunk-level and asset-level results
        const isChunk = !!doc.chunkId
        
        return {
          assetId: doc.assetId,
          score: doc.score || 0,
          content: isChunk ? {
            extracted_text: doc.text || '',
            caption: doc.sectionTitle || '',
            metadata: {
              chunkId: doc.chunkId,
              pageNumber: doc.pageNumber,
              fileName: doc.fileName,
              ...(doc.content?.metadata || {}),
            },
          } : doc.content,
          modality: doc.modality || 'text',
        }
      })

      console.log(`[VectorStore] Vector search returned ${mappedResults.length} results`)
      return mappedResults
    } catch (error: any) {
      // If vector search is not available, fall back to cosine similarity
      console.warn('[VectorStore] Vector search not available, using fallback:', error.message)
      return this.fallbackSearch(queryEmbedding, options)
    }
  }

  /**
   * Fallback search when vector search is not available
   */
  private async fallbackSearch(
    queryEmbedding: number[],
    options: {
      limit?: number
      userId?: string
      groupIds?: string[]
      modality?: 'text' | 'image' | 'pdf'
      domain?: string
    } = {}
  ): Promise<Array<{
    assetId: string
    score: number
    content: any
    modality: string
  }>> {
    const limit = options.limit || 10

    const filter: any = {}
    
    if (options.userId) {
      const orConditions: any[] = [
        { userId: options.userId },
        { groupIds: { $size: 0 } }, // Public assets
      ]
      
      // Only add groupIds filter if not empty (MongoDB doesn't allow $in with empty array)
      if (options.groupIds && options.groupIds.length > 0) {
        orConditions.push({ groupIds: { $in: options.groupIds } })
      }
      
      filter.$or = orConditions
    }
    if (options.modality) {
      filter.modality = options.modality
    }
    // Domain filtering (with backward compatibility)
    if (options.domain) {
      // Include embeddings with matching domain OR embeddings without domain field
      const domainCondition = {
        $or: [
          { domain: options.domain },
          { domain: { $exists: false } }, // Include old embeddings without domain
        ],
      }
      
      // If we already have other conditions, combine with $and
      if (Object.keys(filter).length > 0) {
        const existingFilter = { ...filter }
        filter.$and = [
          existingFilter,
          domainCondition,
        ]
        // Remove the original keys since they're now in $and
        Object.keys(existingFilter).forEach(key => delete filter[key])
      } else {
        // If filter is empty, just use the domain condition
        Object.assign(filter, domainCondition)
      }
    }

    // Simple cosine similarity calculation
    const allDocs = await this.collection.find(filter).limit(100).toArray()
    
    const results = allDocs
      .map((doc: any) => {
        if (!doc.embedding || doc.embedding.length !== queryEmbedding.length) {
          return null
        }
        
        // Calculate cosine similarity
        let dotProduct = 0
        let normA = 0
        let normB = 0
        
        for (let i = 0; i < queryEmbedding.length; i++) {
          dotProduct += queryEmbedding[i] * doc.embedding[i]
          normA += queryEmbedding[i] * queryEmbedding[i]
          normB += doc.embedding[i] * doc.embedding[i]
        }
        
        const similarity = dotProduct / (Math.sqrt(normA) * Math.sqrt(normB))
        
        return {
          assetId: doc.assetId,
          score: similarity,
          content: doc.content,
          modality: doc.modality,
        }
      })
      .filter((result: any) => result !== null && result.score > 0.5)
      .sort((a: any, b: any) => b.score - a.score)
      .slice(0, limit)

    return results as Array<{
      assetId: string
      score: number
      content: any
      modality: string
    }>
  }

  /**
   * Delete embedding by asset ID
   */
  async deleteEmbedding(assetId: string): Promise<void> {
    await this.initialize()
    await this.collection.deleteOne({ assetId })
  }

  /**
   * Delete all embeddings for a user
   */
  async deleteUserEmbeddings(userId: string): Promise<void> {
    await this.initialize()
    await this.collection.deleteMany({ userId })
  }

  /**
   * Store a chunk embedding (chunk-level storage)
   */
  async storeChunk(data: {
    chunkId: string
    assetId: string
    embedding: number[]
    text: string
    tokens: number
    pageNumber?: number
    sectionTitle?: string
    startIndex: number
    endIndex: number
    domain?: string
    userId: string
    groupIds: string[]
    fileName: string
    metadata?: any
  }): Promise<void> {
    try {
      await this.initialize()

      // Validate embedding
      if (!data.embedding || !Array.isArray(data.embedding) || data.embedding.length === 0) {
        throw new Error('Invalid embedding: must be a non-empty array')
      }

      const document = {
        chunkId: data.chunkId,
        assetId: data.assetId,
        embedding: data.embedding,
        text: data.text,
        tokens: data.tokens,
        pageNumber: data.pageNumber,
        sectionTitle: data.sectionTitle,
        startIndex: data.startIndex,
        endIndex: data.endIndex,
        modality: 'text', // Chunks are always text
        source: 'user_upload',
        userId: data.userId,
        groupIds: data.groupIds || [],
        domain: data.domain || 'general',
        fileName: data.fileName,
        metadata: data.metadata || {},
        content: {
          extracted_text: data.text,
          caption: data.sectionTitle || '',
          metadata: {
            filename: data.fileName,
            pageNumber: data.pageNumber,
            chunkId: data.chunkId,
            ...(data.metadata || {}),
          },
        },
        createdAt: new Date(),
      }

      // Upsert (update if exists, insert if not)
      await this.collection.updateOne(
        { chunkId: data.chunkId },
        { $set: document },
        { upsert: true }
      )

      console.log(`[VectorStore] Stored chunk ${data.chunkId} for asset ${data.assetId} (${data.embedding.length} dimensions, domain: ${document.domain})`)
    } catch (error: any) {
      console.error(`[VectorStore] Error storing chunk ${data.chunkId}:`, error)
      throw new Error(`Failed to store chunk: ${error.message}`)
    }
  }

  /**
   * Delete chunks for an asset
   */
  async deleteAssetChunks(assetId: string): Promise<void> {
    await this.initialize()
    const result = await this.collection.deleteMany({ assetId })
    console.log(`[VectorStore] Deleted ${result.deletedCount} chunks for asset ${assetId}`)
  }
}

// Singleton instance
let vectorStoreInstance: VectorStore | null = null

export function getVectorStore(): VectorStore {
  if (!vectorStoreInstance) {
    vectorStoreInstance = new VectorStore()
  }
  return vectorStoreInstance
}
