/**
 * PDF Worker
 * Processes PDF generation jobs in background
 */

import { getQueueManager } from '../QueueManager'
import { PDFGenerator } from '@/lib/kre/multimodal/PDFGenerator'
import { GroundedAnswer } from '@/lib/kre/generation/types'

interface PDFJob {
  query: string
  answer: GroundedAnswer
  userId: string
}

export class PDFWorker {
  private queueManager = getQueueManager()
  private pdfGenerator: PDFGenerator

  constructor() {
    this.pdfGenerator = new PDFGenerator()
    this.registerWorker()
  }

  /**
   * Register worker
   */
  private registerWorker(): void {
    this.queueManager.registerWorker<PDFJob, { url: string }>(
      'pdf',
      async ({ data }) => {
        const { query, answer } = data

        console.log(`[PDFWorker] Generating PDF for query: ${query.substring(0, 50)}...`)

        const pdfAnswer = await this.pdfGenerator.generate(answer, query)

        console.log(`[PDFWorker] PDF generated: ${pdfAnswer.url}`)

        return {
          url: pdfAnswer.url,
        }
      }
    )
  }

  /**
   * Enqueue PDF generation job
   */
  async enqueue(job: PDFJob): Promise<string> {
    return await this.queueManager.enqueue('pdf', job, {
      priority: 5, // Medium priority
    })
  }
}
