import { EmbeddingService } from './EmbeddingService'
import { getVectorStore } from './VectorStore'
import { ChunkingService, Chunk } from './ChunkingService'
import { promises as fs } from 'fs'
import { join } from 'path'
import { isRAGEnabled } from './config'

/**
 * Complete ingestion pipeline: process → chunk → embed → store
 */
export class IngestionPipeline {
  private embeddingService: EmbeddingService
  private vectorStore: ReturnType<typeof getVectorStore>
  private chunkingService: ChunkingService

  constructor() {
    this.embeddingService = new EmbeddingService()
    this.vectorStore = getVectorStore()
    this.chunkingService = new ChunkingService()
  }

  /**
   * Process and ingest an asset
   */
  async ingestAsset(assetId: string): Promise<{
    success: boolean
    assetId: string
    embeddingStored: boolean
    error?: string
  }> {
    try {
      // Get asset from database
      const { connectDB } = await import('@/lib/mongodb')
      await connectDB()
      const RAGAsset = (await import('@/models/RAGAsset')).default
      const asset = await RAGAsset.findOne({ assetId })

      if (!asset) {
        throw new Error(`Asset not found: ${assetId}`)
      }

      if (asset.status !== 'completed') {
        throw new Error(`Asset not processed yet: ${asset.status}`)
      }

      // Check if RAG is enabled
      if (!isRAGEnabled()) {
        console.log(`[IngestionPipeline] RAG is disabled, skipping ingestion for asset ${assetId}`)
        return {
          success: false,
          assetId,
          embeddingStored: false,
          error: 'RAG is disabled',
        }
      }

      // Get domain from asset (default to 'general')
      const domain = asset.domain || 'general'
      console.log(`[IngestionPipeline] Processing asset ${assetId} with domain: ${domain}`)

      // Update KnowledgeAsset status to 'chunking'
      await this.updateKnowledgeAssetStatus(assetId, 'chunking')

      // Read file from disk
      const assetsPath = process.env.RAG_ASSETS_PATH || '.devmate/rag/assets'
      const filePath = join(process.cwd(), assetsPath, asset.filePath)
      const fileBuffer = await fs.readFile(filePath)

      let chunks: Chunk[] = []
      let chunksStored = 0

      if (asset.modality === 'image') {
        // For images, create a single chunk from caption
        const imageBase64 = fileBuffer.toString('base64')
        const caption = asset.caption || asset.extractedText || 'Image'
        
        chunks = await this.chunkingService.chunkText({
          assetId: asset.assetId,
          text: caption,
          fileName: asset.filename,
          domain,
          userId: asset.userId,
          projectId: undefined, // TODO: Add projectId support
          metadata: {
            isDiagram: asset.metadata?.diagram_type !== undefined,
            diagramType: asset.metadata?.diagram_type,
          },
        })
      } else if (asset.modality === 'pdf' || asset.modality === 'text') {
        // For PDFs and text, chunk the extracted text
        const textToEmbed = asset.extractedText || asset.caption || ''
        
        // Validate text is not empty
        if (!textToEmbed.trim()) {
          const errorMsg = `Asset ${assetId} (${asset.filename}) has no extractable text content. Status: ${asset.status}, ExtractedText length: ${asset.extractedText?.length || 0}, Caption length: ${asset.caption?.length || 0}`
          console.error(`[IngestionPipeline] ${errorMsg}`)
          await this.updateKnowledgeAssetStatus(assetId, 'failed', errorMsg)
          throw new Error(errorMsg)
        }

        // Check if asset has tables
        const tables = asset.metadata?.table_count && asset.metadata.table_count > 0
          ? [] // TODO: Extract tables from asset metadata
          : []

        // Chunk with table preservation if tables exist
        if (tables.length > 0) {
          chunks = await this.chunkingService.chunkWithTablePreservation(
            textToEmbed,
            tables,
            {
              assetId: asset.assetId,
              fileName: asset.filename,
              domain,
              userId: asset.userId,
              projectId: undefined,
              pageNumber: asset.metadata?.page_count ? 1 : undefined,
            }
          )
        } else if (asset.metadata?.page_count && asset.metadata.page_count > 1) {
          // Chunk by pages for multi-page PDFs
          chunks = await this.chunkingService.chunkByPages(
            textToEmbed,
            asset.metadata.page_count,
            {
              assetId: asset.assetId,
              fileName: asset.filename,
              domain,
              userId: asset.userId,
              projectId: undefined,
            }
          )
        } else {
          // Regular chunking
          chunks = await this.chunkingService.chunkText({
            assetId: asset.assetId,
            text: textToEmbed,
            fileName: asset.filename,
            domain,
            userId: asset.userId,
            projectId: undefined,
            pageNumber: asset.metadata?.page_count === 1 ? 1 : undefined,
          })
        }
      } else {
        throw new Error(`Unsupported modality: ${asset.modality}`)
      }

      if (chunks.length === 0) {
        const errorMsg = `No chunks created for asset ${assetId}`
        console.error(`[IngestionPipeline] ${errorMsg}`)
        await this.updateKnowledgeAssetStatus(assetId, 'failed', errorMsg)
        throw new Error(errorMsg)
      }

      console.log(`[IngestionPipeline] Created ${chunks.length} chunks for asset ${assetId}`)

      // Update status to 'embedding'
      await this.updateKnowledgeAssetStatus(assetId, 'embedding', undefined, chunks.length)

      // Embed and store chunks (use batch embedding if available)
      const { BatchEmbeddingService } = await import('./BatchEmbeddingService')
      const batchEmbeddingService = new BatchEmbeddingService()

      for (const chunk of chunks) {
        try {
          // Generate embedding for chunk (with automatic batching)
          const embedding = await batchEmbeddingService.embedText(chunk.text)

          // Store chunk in vector database
          await this.vectorStore.storeChunk({
            chunkId: chunk.chunkId,
            assetId: chunk.assetId,
            embedding,
            text: chunk.text,
            tokens: chunk.tokens,
            pageNumber: chunk.pageNumber,
            sectionTitle: chunk.sectionTitle,
            startIndex: chunk.startIndex,
            endIndex: chunk.endIndex,
            domain, // Use domain from asset
            userId: asset.userId,
            groupIds: asset.groupIds || [],
            fileName: asset.filename,
            metadata: chunk.metadata,
          })

          // Store chunk metadata in MongoDB
          const RAGChunk = (await import('@/models/RAGChunk')).default
          await RAGChunk.create({
            chunkId: chunk.chunkId,
            assetId: chunk.assetId,
            text: chunk.text,
            tokens: chunk.tokens,
            pageNumber: chunk.pageNumber,
            sectionTitle: chunk.sectionTitle,
            startIndex: chunk.startIndex,
            endIndex: chunk.endIndex,
            domain,
            userId: asset.userId,
            projectId: undefined,
            fileName: asset.filename,
            uploadedAt: asset.uploadedAt,
            metadata: chunk.metadata,
          })

          chunksStored++
        } catch (chunkError: any) {
          console.error(`[IngestionPipeline] Error storing chunk ${chunk.chunkId}:`, chunkError)
          // Continue with other chunks even if one fails
        }
      }

      // Update KnowledgeAsset status to 'ready'
      await this.updateKnowledgeAssetStatus(assetId, 'ready', undefined, chunksStored)

      console.log(`[IngestionPipeline] Successfully ingested asset ${assetId} with ${chunksStored} chunks (domain: ${domain})`)
      return {
        success: true,
        assetId,
        embeddingStored: chunksStored > 0,
      }
    } catch (error: any) {
      console.error(`[IngestionPipeline] Error ingesting asset ${assetId}:`, error)
      console.error(`[IngestionPipeline] Error message:`, error.message)
      console.error(`[IngestionPipeline] Error stack:`, error.stack)
      
      // Provide more detailed error information
      const errorMessage = error.message || 'Unknown error'
      console.error(`[IngestionPipeline] Failed to ingest asset ${assetId}. Reason: ${errorMessage}`)
      
      return {
        success: false,
        assetId,
        embeddingStored: false,
        error: errorMessage,
      }
    }
  }

  /**
   * Batch ingest multiple assets
   */
  async ingestAssets(assetIds: string[]): Promise<Array<{
    assetId: string
    success: boolean
    error?: string
  }>> {
    const results = []

    for (const assetId of assetIds) {
      const result = await this.ingestAsset(assetId)
      results.push({
        assetId: result.assetId,
        success: result.success,
        error: result.error,
      })
    }

    return results
  }

  /**
   * Update KnowledgeAsset status
   */
  private async updateKnowledgeAssetStatus(
    assetId: string,
    status: 'pending' | 'processing' | 'chunking' | 'embedding' | 'ready' | 'failed',
    error?: string,
    chunksCount?: number
  ): Promise<void> {
    try {
      const { connectDB } = await import('@/lib/mongodb')
      await connectDB()
      const KnowledgeAsset = (await import('@/models/KnowledgeAsset')).default

      const update: any = { status }
      if (error) {
        update.error = error
      }
      if (chunksCount !== undefined) {
        update.chunksCount = chunksCount
      }
      if (status === 'ready') {
        update.processedAt = new Date()
      }

      await KnowledgeAsset.findOneAndUpdate(
        { assetId },
        { $set: update },
        { upsert: true }
      )
    } catch (error: any) {
      console.warn(`[IngestionPipeline] Failed to update KnowledgeAsset status:`, error)
      // Don't throw - this is not critical
    }
  }
}
