import { RetrievalResult } from './Retriever'

export interface BuiltContext {
  textChunks: Array<{
    content: string
    source: string
    score: number
    assetId: string
    metadata?: any // Store metadata for citation formatting
  }>
  imageReferences: Array<{
    caption: string
    assetId: string
    score: number
    metadata?: any // Store metadata for diagram type, etc.
  }>
  metadata: {
    totalResults: number
    modalities: string[]
  }
}

/**
 * Builds grounded context from retrieval results for LLM
 */
export class ContextBuilder {
  /**
   * Build structured context from retrieval results with relevance ranking
   */
  build(retrievalResults: RetrievalResult[]): BuiltContext {
    // Re-rank by multiple factors
    const rankedResults = this.rankResults(retrievalResults)

    const textChunks: BuiltContext['textChunks'] = []
    const imageReferences: BuiltContext['imageReferences'] = []
    const modalities = new Set<string>()

    for (const result of rankedResults) {
      modalities.add(result.modality)

      if (result.modality === 'image') {
        // For images, use caption as the main content
        imageReferences.push({
          caption: result.content.caption || result.content.extracted_text || 'Image',
          assetId: result.assetId,
          score: result.score,
          metadata: result.content.metadata, // Store metadata for diagram type
        })
      } else {
        // For text/PDF, use extracted text
        const content = result.content.extracted_text || result.content.caption || ''
        if (content.trim().length > 0) {
          textChunks.push({
            content: content.substring(0, 1000), // Limit chunk size
            source: result.content.metadata?.filename || result.assetId,
            score: result.score,
            assetId: result.assetId,
            metadata: result.content.metadata, // Store metadata for page count, etc.
          })
        }
      }
    }

    return {
      textChunks,
      imageReferences,
      metadata: {
        totalResults: retrievalResults.length,
        modalities: Array.from(modalities),
      },
    }
  }

  /**
   * Re-rank results by multiple factors
   */
  private rankResults(results: RetrievalResult[]): RetrievalResult[] {
    return results
      .map(result => {
        let adjustedScore = result.score

        // Boost web results slightly (they're already filtered by similarity)
        if (result.source === 'web') {
          adjustedScore *= 1.1
        }

        // Boost recent results (if metadata has date)
        if (result.content.metadata?.uploadedAt) {
          const daysSinceUpload = (Date.now() - new Date(result.content.metadata.uploadedAt).getTime()) / (1000 * 60 * 60 * 24)
          if (daysSinceUpload < 7) {
            adjustedScore *= 1.05 // 5% boost for recent content
          }
        }

        return {
          ...result,
          score: adjustedScore,
        }
      })
      .sort((a, b) => b.score - a.score) // Sort by adjusted score
  }

  /**
   * Format context as prompt for LLM with enhanced citations
   */
  formatAsPrompt(context: BuiltContext, userQuery: string): string {
    let prompt = `You are answering a user's question using the following retrieved context from a knowledge base. ALWAYS cite your sources.\n\n`

    // Add text chunks with enhanced citations
    if (context.textChunks.length > 0) {
      prompt += `## Text References:\n\n`
      context.textChunks.forEach((chunk, idx) => {
        const sourceName = chunk.source
        const pageInfo = chunk.metadata?.page_count 
          ? ` (${chunk.metadata.page_count} pages)`
          : ''
        
        prompt += `[${idx + 1}] Source: ${sourceName}${pageInfo}\n`
        prompt += `Content: ${chunk.content}\n`
        prompt += `Relevance: ${chunk.score.toFixed(2)}\n\n`
      })
    }

    // Add image references with diagram type info
    if (context.imageReferences.length > 0) {
      prompt += `## Image References:\n\n`
      context.imageReferences.forEach((img, idx) => {
        const diagramInfo = img.metadata?.diagram_type
          ? ` (${img.metadata.diagram_type})`
          : ''
        
        prompt += `[Image ${idx + 1}]${diagramInfo} ${img.caption}\n`
        prompt += `Relevance: ${img.score.toFixed(2)}\n\n`
      })
    }

    prompt += `## User Question:\n${userQuery}\n\n`
    prompt += `## Instructions:\n`
    prompt += `- Answer the user's question using the provided context\n`
    prompt += `- ALWAYS cite sources in your response using format: "According to [1]..." or "[1] Source: filename.pdf"\n`
    prompt += `- For images, use: "As shown in [Image 1]..." or "[Image 1] diagram_type: caption"\n`
    prompt += `- Include page numbers for PDFs when available: "[1] Source: filename.pdf (Page 3)"\n`
    prompt += `- If the context doesn't contain relevant information, say so clearly\n`
    prompt += `- Be specific and accurate based on the retrieved content\n`
    prompt += `- Format citations naturally within your response, not just at the end\n`

    return prompt
  }

  /**
   * Format context for vision-capable LLM (includes image data) with citations
   */
  formatAsVisionPrompt(
    context: BuiltContext,
    userQuery: string,
    userImage?: string
  ): {
    textPrompt: string
    imageData?: string
  } {
    let textPrompt = `You are answering a user's question using retrieved context from a knowledge base. ALWAYS cite your sources.\n\n`

    // Add text chunks with citations
    if (context.textChunks.length > 0) {
      textPrompt += `## Retrieved Text Context:\n\n`
      context.textChunks.forEach((chunk, idx) => {
        const sourceName = chunk.source
        textPrompt += `[${idx + 1}] Source: ${sourceName}\n`
        textPrompt += `Content: ${chunk.content}\n`
        textPrompt += `Relevance: ${chunk.score.toFixed(2)}\n\n`
      })
    }

    // Add image references with diagram info
    if (context.imageReferences.length > 0) {
      textPrompt += `## Retrieved Image Descriptions:\n\n`
      context.imageReferences.forEach((img, idx) => {
        const diagramInfo = img.metadata?.diagram_type
          ? ` (${img.metadata.diagram_type} diagram)`
          : ''
        
        textPrompt += `[Image ${idx + 1}]${diagramInfo} ${img.caption}\n`
        textPrompt += `Relevance: ${img.score.toFixed(2)}\n\n`
      })
    }

    textPrompt += `## User Question:\n${userQuery}\n\n`
    textPrompt += `## Instructions:\n`
    textPrompt += `- Answer using the provided context\n`
    textPrompt += `- If the user provided an image, analyze it along with the retrieved context\n`
    textPrompt += `- ALWAYS cite sources: "According to [1]..." or "[Image 1] shows..."\n`
    textPrompt += `- Be specific and cite accurately\n`

    return {
      textPrompt,
      imageData: userImage,
    }
  }
}
