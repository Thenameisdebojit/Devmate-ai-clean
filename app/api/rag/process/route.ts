import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { promises as fs } from 'fs'
import { join } from 'path'
import { ImageProcessor } from '@/lib/rag/ImageProcessor'
import { PDFProcessor } from '@/lib/rag/PDFProcessor'

export const runtime = 'nodejs'
export const maxDuration = 300 // 5 minutes for processing

/**
 * POST /api/rag/process
 * Process uploaded files: OCR, captioning, embedding
 * Auth: Super users only
 */
export async function POST(req: NextRequest) {
  try {
    // Check authentication
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    // Check user role
    const { connectDB } = await import('@/lib/mongodb')
    await connectDB()
    const User = (await import('@/models/User')).default
    const user = await User.findById(currentUser.userId)
    
    if (!user || (user.role !== 'super_user' && user.role !== 'admin')) {
      return NextResponse.json(
        { error: 'Only super users can process assets' },
        { status: 403 }
      )
    }

    const { assetIds } = await req.json()

    if (!assetIds || !Array.isArray(assetIds) || assetIds.length === 0) {
      return NextResponse.json(
        { error: 'Asset IDs are required' },
        { status: 400 }
      )
    }

    // Get assets from database
    const RAGAsset = (await import('@/models/RAGAsset')).default
    const assets = await RAGAsset.find({ assetId: { $in: assetIds } })

    if (assets.length === 0) {
      return NextResponse.json(
        { error: 'No assets found' },
        { status: 404 }
      )
    }

    const assetsPath = process.env.RAG_ASSETS_PATH || '.devmate/rag/assets'
    const processedAssets = []

    // Process each asset
    for (const asset of assets) {
      try {
        // Update status to processing
        asset.status = 'processing'
        await asset.save()

        // Update KnowledgeAsset status
        const KnowledgeAsset = (await import('@/models/KnowledgeAsset')).default
        await KnowledgeAsset.findOneAndUpdate(
          { assetId: asset.assetId },
          { $set: { status: 'processing' } }
        )

        // Read file from disk
        const filePath = join(process.cwd(), assetsPath, asset.filePath)
        const fileBuffer = await fs.readFile(filePath)

        let processedData: {
          extractedText: string
          caption: string
          tags: string[]
          ocrConfidence?: number
          tableCount?: number
          tables?: Array<{ markdown: string; rows: number; columns: number }>
          diagramType?: string
          uiElements?: string[]
          pageCount?: number
        }

        // Process based on modality
        if (asset.modality === 'image') {
          const imageProcessor = new ImageProcessor()
          const imageData = await imageProcessor.processImage(fileBuffer, asset.mimeType)
          processedData = {
            extractedText: imageData.extractedText,
            caption: imageData.caption,
            tags: imageData.tags,
            ocrConfidence: imageData.ocrConfidence,
            tableCount: imageData.tables?.length || 0,
            tables: imageData.tables,
            diagramType: imageData.diagramType,
            uiElements: imageData.uiElements,
          }
        } else if (asset.modality === 'pdf') {
          const pdfProcessor = new PDFProcessor()
          const pdfData = await pdfProcessor.processPDF(fileBuffer)
          processedData = {
            extractedText: pdfData.extractedText,
            caption: pdfData.caption,
            tags: pdfData.tags,
            tableCount: pdfData.tableCount,
            tables: pdfData.tables,
            pageCount: pdfData.pageCount,
          }
        } else {
          throw new Error(`Unsupported modality: ${asset.modality}`)
        }

        // Validate extracted text is not empty (critical for PDFs and text)
        if ((asset.modality === 'pdf' || asset.modality === 'text') && !processedData.extractedText?.trim()) {
          const warningMsg = `Asset ${asset.assetId} (${asset.filename}) has no extractable text content. This may be a scanned PDF or corrupted file.`
          console.warn(`[RAG-Process] ${warningMsg}`)
          // Still save the asset but mark it with a warning
          asset.error = warningMsg
        }

        // Update asset with processed data
        asset.extractedText = processedData.extractedText
        asset.caption = processedData.caption
        asset.tags = processedData.tags
        asset.status = 'completed'
        asset.processedAt = new Date()

        // Update KnowledgeAsset metadata
        const KnowledgeAsset = (await import('@/models/KnowledgeAsset')).default
        await KnowledgeAsset.findOneAndUpdate(
          { assetId: asset.assetId },
          {
            $set: {
              status: 'completed', // Will be updated to 'ready' after ingestion
              metadata: {
                fileSize: asset.size,
                pageCount: processedData.pageCount,
                tableCount: processedData.tableCount,
                modality: asset.modality,
                mimeType: asset.mimeType,
                tags: processedData.tags,
              },
            },
          }
        )

        // Log processing success with details
        console.log(`[RAG-Process] Successfully processed asset ${asset.assetId} (${asset.modality}):`)
        console.log(`  - Extracted text length: ${processedData.extractedText?.length || 0} characters`)
        console.log(`  - Caption: ${processedData.caption?.substring(0, 100) || 'N/A'}...`)
        console.log(`  - Tags: ${processedData.tags?.length || 0} tags`)
        if (asset.modality === 'pdf') {
          console.log(`  - Pages: ${processedData.pageCount || 0}`)
          console.log(`  - Tables: ${processedData.tableCount || 0}`)
        }

        // Update metadata with enhanced information
        if (!asset.metadata) {
          asset.metadata = { source: 'upload' }
        }

        // Add OCR confidence, table count, diagram type, etc.
        if (processedData.ocrConfidence !== undefined) {
          asset.metadata.ocr_confidence = processedData.ocrConfidence
        }
        if (processedData.tableCount !== undefined) {
          asset.metadata.table_count = processedData.tableCount
        }
        if (processedData.diagramType) {
          asset.metadata.diagram_type = processedData.diagramType
        }
        if (processedData.uiElements) {
          asset.metadata.ui_elements = processedData.uiElements
        }
        if (processedData.pageCount) {
          asset.metadata.page_count = processedData.pageCount
        }

        await asset.save()

        processedAssets.push({
          assetId: asset.assetId,
          status: 'completed',
          caption: asset.caption,
          tags: asset.tags,
        })

        // Generate embedding and store in vector DB
        try {
          console.log(`[RAG-Process] Starting ingestion for asset ${asset.assetId} (domain: ${asset.domain || 'general'})`)
          const { IngestionPipeline } = await import('@/lib/rag/IngestionPipeline')
          const pipeline = new IngestionPipeline()
          const ingestResult = await pipeline.ingestAsset(asset.assetId)
          
          if (!ingestResult.success) {
            const errorMsg = `Ingestion failed: ${ingestResult.error}`
            console.error(`[RAG-Process] Failed to ingest asset ${asset.assetId}:`, errorMsg)
            console.error(`[RAG-Process] Asset details:`, {
              assetId: asset.assetId,
              filename: asset.filename,
              modality: asset.modality,
              domain: asset.domain,
              extractedTextLength: asset.extractedText?.length || 0,
              captionLength: asset.caption?.length || 0,
              status: asset.status,
            })
            asset.error = asset.error 
              ? `${asset.error}; ${errorMsg}`
              : errorMsg
            await asset.save()
          } else {
            console.log(`[RAG-Process] Successfully ingested asset ${asset.assetId} into vector store (domain: ${asset.domain || 'general'})`)
          }
        } catch (ingestError: any) {
          const errorMsg = `Ingestion error: ${ingestError.message}`
          console.error(`[RAG-Process] Error ingesting asset ${asset.assetId}:`, ingestError)
          console.error(`[RAG-Process] Error stack:`, ingestError.stack)
          console.error(`[RAG-Process] Asset details:`, {
            assetId: asset.assetId,
            filename: asset.filename,
            modality: asset.modality,
            domain: asset.domain,
            extractedTextLength: asset.extractedText?.length || 0,
            captionLength: asset.caption?.length || 0,
          })
          asset.error = asset.error 
            ? `${asset.error}; ${errorMsg}`
            : errorMsg
          await asset.save()
          // Don't fail the entire process if ingestion fails, but log it
        }
      } catch (error: any) {
        console.error(`[RAG-Process] Error processing asset ${asset.assetId}:`, error)
        asset.status = 'error'
        asset.error = error.message
        await asset.save()

        processedAssets.push({
          assetId: asset.assetId,
          status: 'error',
          error: error.message,
        })
      }
    }

    return NextResponse.json({
      success: true,
      processed: processedAssets,
      count: processedAssets.length,
    })
  } catch (error: any) {
    console.error('[RAG-Process] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to process assets' },
      { status: 500 }
    )
  }
}
