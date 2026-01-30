import { NextRequest, NextResponse } from 'next/server'
import { validateRAGConfig, logValidationResult } from '@/lib/rag/ConfigValidator'

/**
 * GET /api/rag/health
 * Check RAG system health
 */
export async function GET(req: NextRequest) {
  try {
    const health: any = {
      timestamp: new Date().toISOString(),
      status: 'healthy',
      components: {},
    }

    // Validate configuration
    const configValidation = await validateRAGConfig()
    health.components.config = {
      status: configValidation.valid ? 'healthy' : 'unhealthy',
      errors: configValidation.errors,
      warnings: configValidation.warnings,
    }

    // Check MongoDB connection
    try {
      const { connectDB } = await import('@/lib/mongodb')
      await connectDB()
      const mongoose = await import('mongoose')
      const db = mongoose.default.connection.db
      
      if (db) {
        const collection = db.collection('rag_embeddings')
        const count = await collection.countDocuments()
        
        health.components.mongodb = {
          status: 'healthy',
          connected: true,
          embeddingCount: count,
        }
      } else {
        health.components.mongodb = {
          status: 'unhealthy',
          connected: false,
        }
      }
    } catch (error: any) {
      health.components.mongodb = {
        status: 'unhealthy',
        error: error.message,
      }
    }

    // Check embedding service
    try {
      const { EmbeddingService } = await import('@/lib/rag/EmbeddingService')
      const embeddingService = new EmbeddingService()
      health.components.embedding = {
        status: 'healthy',
      }
    } catch (error: any) {
      health.components.embedding = {
        status: 'unhealthy',
        error: error.message,
      }
    }

    // Check vector store
    try {
      const { getVectorStore } = await import('@/lib/rag/VectorStore')
      const vectorStore = getVectorStore()
      await vectorStore.initialize()
      health.components.vectorStore = {
        status: 'healthy',
      }
    } catch (error: any) {
      health.components.vectorStore = {
        status: 'unhealthy',
        error: error.message,
      }
    }

    // Check RAG assets
    try {
      const { connectDB } = await import('@/lib/mongodb')
      await connectDB()
      const RAGAsset = (await import('@/models/RAGAsset')).default
      const assetCount = await RAGAsset.countDocuments()
      const pendingCount = await RAGAsset.countDocuments({ status: 'pending' })
      const processingCount = await RAGAsset.countDocuments({ status: 'processing' })
      const completedCount = await RAGAsset.countDocuments({ status: 'completed' })
      const errorCount = await RAGAsset.countDocuments({ status: 'error' })

      health.components.assets = {
        status: 'healthy',
        total: assetCount,
        pending: pendingCount,
        processing: processingCount,
        completed: completedCount,
        error: errorCount,
      }
    } catch (error: any) {
      health.components.assets = {
        status: 'unhealthy',
        error: error.message,
      }
    }

    // Determine overall status
    const componentStatuses = Object.values(health.components).map((c: any) => c.status)
    if (componentStatuses.some((s) => s === 'unhealthy')) {
      health.status = 'degraded'
    }
    if (componentStatuses.every((s) => s === 'unhealthy')) {
      health.status = 'unhealthy'
    }

    const statusCode = health.status === 'healthy' ? 200 : health.status === 'degraded' ? 200 : 503

    return NextResponse.json(health, { status: statusCode })
  } catch (error: any) {
    console.error('[RAG-Health] Error:', error)
    return NextResponse.json(
      {
        timestamp: new Date().toISOString(),
        status: 'unhealthy',
        error: error.message,
      },
      { status: 503 }
    )
  }
}
