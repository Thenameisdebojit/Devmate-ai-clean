/**
 * Elasticsearch Client for KRE General Domain
 * Handles connection, index management, and health checks
 */

interface ElasticsearchConfig {
  url: string
  index: string
  username?: string
  password?: string
}

interface IndexMapping {
  properties: {
    [key: string]: {
      type: string
      analyzer?: string
      boost?: number
    }
  }
}

export class ElasticsearchClient {
  private config: ElasticsearchConfig
  private client: any = null

  constructor() {
    this.config = {
      url: process.env.ELASTICSEARCH_URL || 'http://localhost:9201',
      index: process.env.ELASTICSEARCH_INDEX || 'kre-general-documents',
      username: process.env.ELASTICSEARCH_USERNAME,
      password: process.env.ELASTICSEARCH_PASSWORD,
    }
  }

  /**
   * Initialize Elasticsearch client
   */
  async initialize(): Promise<void> {
    try {
      // Dynamic import to avoid bundling issues
      const { Client } = await import('@elastic/elasticsearch')
      
      const clientConfig: any = {
        node: this.config.url,
      }

      if (this.config.username && this.config.password) {
        clientConfig.auth = {
          username: this.config.username,
          password: this.config.password,
        }
      }

      this.client = new Client(clientConfig)

      // Test connection
      await this.healthCheck()
      
      console.log('[ElasticsearchClient] Connected to Elasticsearch:', this.config.url)
    } catch (error: any) {
      console.error('[ElasticsearchClient] Initialization failed:', error.message)
      throw new Error(`Elasticsearch connection failed: ${error.message}`)
    }
  }

  /**
   * Get or create Elasticsearch client
   */
  private async getClient() {
    if (!this.client) {
      await this.initialize()
    }
    return this.client
  }

  /**
   * Health check with retry logic
   */
  async healthCheck(): Promise<boolean> {
    const maxRetries = 3
    const retryDelay = 1000 // 1 second

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const client = await this.getClient()
        const response = await client.cluster.health()
        // Handle both v7 and v8+ response formats
        const status = (response as any).status || (response as any).body?.status
        return status === 'green' || status === 'yellow'
      } catch (error: any) {
        if (attempt === maxRetries) {
          console.error('[ElasticsearchClient] Health check failed after retries:', error.message)
          return false
        }
        console.warn(`[ElasticsearchClient] Health check attempt ${attempt} failed, retrying...`)
        await new Promise(resolve => setTimeout(resolve, retryDelay * attempt))
      }
    }
    return false
  }

  /**
   * Create index with mapping if it doesn't exist
   */
  async ensureIndex(): Promise<void> {
    try {
      const client = await this.getClient()
      const existsResponse = await client.indices.exists({ index: this.config.index })
      // Handle both v7 (returns boolean) and v8+ (returns { body: boolean } or boolean)
      const exists = typeof existsResponse === 'boolean' ? existsResponse : (existsResponse as any).body ?? existsResponse

      if (!exists) {
        const mapping: IndexMapping = {
          properties: {
            title: {
              type: 'text',
              analyzer: 'kre_english_analyzer',
              search_analyzer: 'kre_english_analyzer',
              boost: 2.0,
            },
            content: {
              type: 'text',
              analyzer: 'kre_english_analyzer',
              search_analyzer: 'kre_english_analyzer',
            },
            url: {
              type: 'keyword',
            },
            domain: {
              type: 'keyword',
            },
            authorityScore: {
              type: 'float',
            },
            publishedDate: {
              type: 'date',
            },
            chunkId: {
              type: 'keyword',
            },
            userId: {
              type: 'keyword',
            },
            groupIds: {
              type: 'keyword',
            },
          },
        }

        await client.indices.create({
          index: this.config.index,
          mappings: mapping,
          settings: {
            number_of_shards: 1,
            number_of_replicas: 0, // 0 for local dev, 1+ for production
            analysis: {
              analyzer: {
                kre_english_analyzer: {
                  type: 'custom',
                  tokenizer: 'standard',
                  filter: [
                    'lowercase',
                    'kre_stemmer',
                    'kre_stop',
                    'kre_synonyms',
                  ],
                },
              },
              filter: {
                kre_stemmer: {
                  type: 'stemmer',
                  language: 'english',
                },
                kre_stop: {
                  type: 'stop',
                  stopwords: '_english_',
                },
                kre_synonyms: {
                  type: 'synonym',
                  synonyms: [
                    'ai,artificial intelligence,machine learning,ml',
                    'api,application programming interface',
                    'ui,user interface,ux,user experience',
                    'db,database,datastore',
                    'http,https,web,internet',
                    'js,javascript,typescript,ts',
                    'react,reactjs,react.js',
                    'node,nodejs,node.js',
                    'aws,amazon web services,cloud',
                    'gcp,google cloud platform,cloud',
                    'azure,microsoft azure,cloud',
                  ],
                },
              },
            },
          },
        })

        console.log('[ElasticsearchClient] Created index:', this.config.index)
      }
    } catch (error: any) {
      console.error('[ElasticsearchClient] Index creation failed:', error.message)
      throw new Error(`Failed to create index: ${error.message}`)
    }
  }

  /**
   * Index a single document
   */
  async indexDocument(document: {
    id?: string
    title: string
    content: string
    url: string
    domain: string
    authorityScore?: number
    publishedDate?: string
    chunkId?: string
    userId?: string
    groupIds?: string[]
  }): Promise<void> {
    try {
      const client = await this.getClient()
      
      // Ensure domain is 'general' for isolation
      if (document.domain !== 'general') {
        throw new Error('ElasticsearchClient only indexes General domain documents')
      }

      await client.index({
        index: this.config.index,
        id: document.id || document.chunkId,
        document: {
          ...document,
          domain: 'general', // Enforce domain isolation
        },
      })
    } catch (error: any) {
      console.error('[ElasticsearchClient] Index document failed:', error.message)
      throw error
    }
  }

  /**
   * Bulk index documents
   */
  async bulkIndex(documents: Array<{
    id?: string
    title: string
    content: string
    url: string
    domain: string
    authorityScore?: number
    publishedDate?: string
    chunkId?: string
    userId?: string
    groupIds?: string[]
  }>): Promise<{ succeeded: number; failed: number }> {
    try {
      const client = await this.getClient()
      
      const body = documents.flatMap((doc) => {
        // Enforce domain isolation
        if (doc.domain !== 'general') {
          console.warn('[ElasticsearchClient] Skipping non-General domain document:', doc.url)
          return []
        }

        return [
          { index: { _index: this.config.index, _id: doc.id || doc.chunkId } },
          {
            ...doc,
            domain: 'general', // Enforce domain isolation
          },
        ]
      })

      if (body.length === 0) {
        return { succeeded: 0, failed: 0 }
      }

      const response = await client.bulk({ body })

      const succeeded = response.items.filter((item: any) => item.index?.status === 201 || item.index?.status === 200).length
      const failed = response.items.filter((item: any) => item.index?.error).length

      if (failed > 0) {
        console.warn('[ElasticsearchClient] Some documents failed to index:', failed)
      }

      return { succeeded, failed }
    } catch (error: any) {
      console.error('[ElasticsearchClient] Bulk index failed:', error.message)
      throw error
    }
  }

  /**
   * Search documents using BM25
   */
  async search(query: string, options: {
    limit?: number
    userId?: string
    groupIds?: string[]
  } = {}): Promise<Array<{
    id: string
    title: string
    content: string
    url: string
    score: number
    authorityScore?: number
    publishedDate?: string
  }>> {
    try {
      const client = await this.getClient()
      
      const limit = options.limit || 20

      // Build query with domain filter
      const mustClauses: any[] = [
        {
          multi_match: {
            query,
            fields: ['title^2', 'content'],
            type: 'best_fields',
            fuzziness: 'AUTO',
          },
        },
        {
          term: {
            domain: 'general', // Domain isolation
          },
        },
      ]

      // Add user/group filters if provided
      if (options.userId) {
        mustClauses.push({
          term: {
            userId: options.userId,
          },
        })
      }

      if (options.groupIds && options.groupIds.length > 0) {
        mustClauses.push({
          terms: {
            groupIds: options.groupIds,
          },
        })
      }

      const response = await client.search({
        index: this.config.index,
        query: {
          bool: {
            must: mustClauses,
          },
        },
        size: limit,
      })

      // Handle both v7 and v8+ response formats
      const hits = (response as any).hits?.hits || (response as any).body?.hits?.hits || []
      return hits.map((hit: any) => ({
        id: hit._id,
        title: hit._source.title,
        content: hit._source.content,
        url: hit._source.url,
        score: hit._score,
        authorityScore: hit._source.authorityScore,
        publishedDate: hit._source.publishedDate,
      }))
    } catch (error: any) {
      console.error('[ElasticsearchClient] Search failed:', error.message)
      throw error
    }
  }

  /**
   * Delete document by ID
   */
  async deleteDocument(id: string): Promise<void> {
    try {
      const client = await this.getClient()
      await client.delete({
        index: this.config.index,
        id,
      })
    } catch (error: any) {
      console.error('[ElasticsearchClient] Delete document failed:', error.message)
      throw error
    }
  }

  /**
   * Delete index (use with caution)
   */
  async deleteIndex(): Promise<void> {
    try {
      const client = await this.getClient()
      await client.indices.delete({ index: this.config.index })
      console.log('[ElasticsearchClient] Deleted index:', this.config.index)
    } catch (error: any) {
      console.error('[ElasticsearchClient] Delete index failed:', error.message)
      throw error
    }
  }

  /**
   * Get index stats
   */
  async getStats(): Promise<{
    documentCount: number
    indexSize: string
  }> {
    try {
      const client = await this.getClient()
      const stats = await client.indices.stats({ index: this.config.index })
      
      // Handle both v7 and v8+ response formats
      const indices = (stats as any).indices || (stats as any).body?.indices || {}
      const indexStats = indices[this.config.index]?.total || {}
      return {
        documentCount: indexStats.docs?.count || 0,
        indexSize: String(indexStats.store?.size_in_bytes || 0),
      }
    } catch (error: any) {
      console.error('[ElasticsearchClient] Get stats failed:', error.message)
      return { documentCount: 0, indexSize: '0' }
    }
  }
}

// Singleton instance
let elasticsearchClient: ElasticsearchClient | null = null

export function getElasticsearchClient(): ElasticsearchClient {
  if (!elasticsearchClient) {
    elasticsearchClient = new ElasticsearchClient()
  }
  return elasticsearchClient
}
