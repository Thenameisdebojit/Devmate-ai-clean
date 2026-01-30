/**
 * Workspace Retriever
 * Searches active project files, runtime logs, and code structure
 */

import { ContextChunk } from '../ContextChunk'
import { getKREConfig } from '../config'
import { WorkspaceRegistry } from '../../workspace/WorkspaceRegistry'
import { getProjectRootManager } from '../../workspace/ProjectRootManager'
import { promises as fs } from 'fs'
import { join } from 'path'
import { readFile } from 'fs/promises'

export class WorkspaceRetriever {
  private config = getKREConfig()

  /**
   * Retrieve from workspace (active project files and logs)
   */
  async retrieve(
    query: string,
    projectId: string | undefined,
    subQueries: string[] = []
  ): Promise<ContextChunk[]> {
    if (!this.config.workspaceSearchEnabled || !projectId) {
      return []
    }

    const allChunks: ContextChunk[] = []

    try {
      // Get project root path
      const rootManager = getProjectRootManager()
      const projectPath = await rootManager.getProjectRoot(projectId)

      if (!projectPath) {
        console.warn('[WorkspaceRetriever] Project root not found')
        return []
      }

      // Search in parallel: files, logs, code structure
      const [fileChunks, logChunks, codeChunks] = await Promise.all([
        this.searchFiles(projectPath, query, subQueries),
        this.searchLogs(projectPath, query),
        this.searchCodeStructure(projectPath, query),
      ])

      allChunks.push(...fileChunks, ...logChunks, ...codeChunks)

      console.log(`[WorkspaceRetriever] Retrieved ${allChunks.length} chunks from workspace`)
      return allChunks
    } catch (error: any) {
      console.error('[WorkspaceRetriever] Retrieval error:', error)
      return []
    }
  }

  /**
   * Search project files (grep-like)
   */
  private async searchFiles(
    projectPath: string,
    query: string,
    subQueries: string[] = []
  ): Promise<ContextChunk[]> {
    const chunks: ContextChunk[] = []
    const searchTerms = [query, ...subQueries].map(q => q.toLowerCase())

    try {
      // Get all files in project (excluding node_modules, .git, etc.)
      const files = await this.getProjectFiles(projectPath)

      // Search in files (limit to first 50 files for performance)
      for (const filePath of files.slice(0, 50)) {
        try {
          const fullPath = join(projectPath, filePath)
          const content = await readFile(fullPath, 'utf-8')

          // Check if any search term matches
          const lowerContent = content.toLowerCase()
          const matches = searchTerms.some(term => lowerContent.includes(term))

          if (matches) {
            // Extract relevant snippet (context around match)
            const snippet = this.extractSnippet(content, query, 300)

            chunks.push(
              ContextChunk.create({
                content: snippet,
                source: 'workspace',
                confidence: 0.7,
                modality: 'text',
                metadata: {
                  fileName: filePath.split('/').pop() || filePath,
                  filePath,
                  projectId: undefined, // Will be set by caller
                },
              })
            )
          }
        } catch (fileError: any) {
          // Skip files that can't be read
          continue
        }
      }
    } catch (error: any) {
      console.warn('[WorkspaceRetriever] File search error:', error.message)
    }

    return chunks
  }

  /**
   * Search runtime logs
   */
  private async searchLogs(projectPath: string, query: string): Promise<ContextChunk[]> {
    const chunks: ContextChunk[] = []
    const logsPath = join(projectPath, '.devmate', 'logs')

    try {
      // Check if logs directory exists
      try {
        await fs.access(logsPath)
      } catch {
        // No logs directory
        return []
      }

      // Get log files
      const logFiles = await fs.readdir(logsPath)
      const searchTerm = query.toLowerCase()

      // Search in recent log files (last 5)
      for (const logFile of logFiles.slice(-5)) {
        try {
          const logPath = join(logsPath, logFile)
          const content = await readFile(logPath, 'utf-8')

          if (content.toLowerCase().includes(searchTerm)) {
            const snippet = this.extractSnippet(content, query, 200)

            chunks.push(
              ContextChunk.create({
                content: `[Runtime Log] ${snippet}`,
                source: 'workspace',
                confidence: 0.6,
                modality: 'text',
                metadata: {
                  fileName: logFile,
                  filePath: logPath,
                },
              })
            )
          }
        } catch (logError: any) {
          continue
        }
      }
    } catch (error: any) {
      console.warn('[WorkspaceRetriever] Log search error:', error.message)
    }

    return chunks
  }

  /**
   * Search code structure (functions, classes, exports)
   */
  private async searchCodeStructure(projectPath: string, query: string): Promise<ContextChunk[]> {
    const chunks: ContextChunk[] = []
    const searchTerm = query.toLowerCase()

    try {
      const files = await this.getProjectFiles(projectPath)
      const codeFiles = files.filter(f => /\.(ts|tsx|js|jsx|py|java|go|rs)$/.test(f))

      for (const filePath of codeFiles.slice(0, 20)) {
        try {
          const fullPath = join(projectPath, filePath)
          const content = await readFile(fullPath, 'utf-8')

          // Extract code structure
          const functions = this.extractFunctions(content)
          const classes = this.extractClasses(content)
          const exports = this.extractExports(content)

          // Check if query matches any structure
          const allStructures = [...functions, ...classes, ...exports]
          const matching = allStructures.filter(s => s.toLowerCase().includes(searchTerm))

          if (matching.length > 0) {
            chunks.push(
              ContextChunk.create({
                content: `Code structure in ${filePath}:\n${matching.join('\n')}`,
                source: 'workspace',
                confidence: 0.75,
                modality: 'text',
                metadata: {
                  fileName: filePath.split('/').pop() || filePath,
                  filePath,
                },
              })
            )
          }
        } catch (fileError: any) {
          continue
        }
      }
    } catch (error: any) {
      console.warn('[WorkspaceRetriever] Code structure search error:', error.message)
    }

    return chunks
  }

  /**
   * Get all project files (excluding node_modules, .git, etc.)
   */
  private async getProjectFiles(projectPath: string, basePath: string = ''): Promise<string[]> {
    const files: string[] = []
    const excludeDirs = ['node_modules', '.git', '.next', 'dist', 'build', '.devmate']

    try {
      const entries = await fs.readdir(join(projectPath, basePath), { withFileTypes: true })

      for (const entry of entries) {
        const relativePath = basePath ? `${basePath}/${entry.name}` : entry.name

        // Skip excluded directories
        if (entry.isDirectory() && excludeDirs.includes(entry.name)) {
          continue
        }

        if (entry.isDirectory()) {
          const subFiles = await this.getProjectFiles(projectPath, relativePath)
          files.push(...subFiles)
        } else {
          files.push(relativePath)
        }
      }
    } catch (error: any) {
      // Ignore permission errors
    }

    return files
  }

  /**
   * Extract snippet around match
   */
  private extractSnippet(content: string, query: string, maxLength: number): string {
    const lowerContent = content.toLowerCase()
    const lowerQuery = query.toLowerCase()
    const index = lowerContent.indexOf(lowerQuery)

    if (index === -1) {
      // No match, return beginning
      return content.substring(0, maxLength) + (content.length > maxLength ? '...' : '')
    }

    // Extract context around match
    const start = Math.max(0, index - maxLength / 2)
    const end = Math.min(content.length, index + query.length + maxLength / 2)
    const snippet = content.substring(start, end)

    return (start > 0 ? '...' : '') + snippet + (end < content.length ? '...' : '')
  }

  /**
   * Extract function definitions
   */
  private extractFunctions(content: string): string[] {
    const functions: string[] = []
    // Match function declarations (simple regex, not perfect)
    const functionRegex = /(?:function|const|let|var)\s+(\w+)\s*[=\(]/g
    let match
    while ((match = functionRegex.exec(content)) !== null) {
      functions.push(`function ${match[1]}`)
    }
    return functions
  }

  /**
   * Extract class definitions
   */
  private extractClasses(content: string): string[] {
    const classes: string[] = []
    const classRegex = /class\s+(\w+)/g
    let match
    while ((match = classRegex.exec(content)) !== null) {
      classes.push(`class ${match[1]}`)
    }
    return classes
  }

  /**
   * Extract exports
   */
  private extractExports(content: string): string[] {
    const exports: string[] = []
    const exportRegex = /export\s+(?:default\s+)?(?:function|class|const|let|var)\s+(\w+)/g
    let match
    while ((match = exportRegex.exec(content)) !== null) {
      exports.push(`export ${match[1]}`)
    }
    return exports
  }
}
