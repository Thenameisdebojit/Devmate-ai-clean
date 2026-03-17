# KRE Development Guide

## Overview

This guide provides instructions for developing and working with the Knowledge Retrieval Engine (KRE) for the General domain.

## Prerequisites

- Node.js 20+
- Docker Desktop (for local services)
- npm or yarn

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Start Development Services

**Unix/Mac:**
```bash
bash scripts/dev-setup.sh
```

**Windows:**
```powershell
powershell scripts/dev-setup.ps1
```

**Or using npm:**
```bash
npm run dev:services
```

This will start:
- PostgreSQL (port 5433)
- Redis (port 6380)
- MongoDB (port 27018)
- Elasticsearch (port 9201)
- Weaviate (port 8081)

### 3. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your API keys:

```bash
cp .env.example .env.local
```

Required for KRE:
- `KRE_ENABLED=true`
- At least one web search API key: `TAVILY_API_KEY`, `BRAVE_API_KEY`, or `BING_SEARCH_API_KEY`
- At least one LLM API key: `OPENAI_API_KEY` or `GEMINI_API_KEY`

Optional but recommended:
- `ELASTICSEARCH_URL=http://localhost:9201`
- `WEAVIATE_URL=http://localhost:8081`

Phase 2 (Optional):
- `VLLM_ENABLED=true` - Enable self-hosted vLLM
- `VLLM_URL=http://localhost:8000` - vLLM server URL
- `VLLM_MODEL=meta-llama/Llama-3.3-70B-Instruct` - Model to use
- `KRE_MULTI_PASS_ENABLED=true` - Enable multi-pass generation
- `KRE_MULTI_HOP_ENABLED=true` - Enable multi-hop reasoning

### 4. Start Development Server

```bash
npm run dev
```

The app will be available at `http://localhost:5000`

## Architecture

### Directory Structure

```
lib/kre/
├── config.ts                 # KRE configuration
├── KREEngine.ts              # Main orchestration engine
├── QueryNormalizer.ts        # Query normalization
├── RetrievalOrchestrator.ts  # Retrieval coordination
├── context/                  # Context building
├── generation/               # Answer generation
├── retrievers/               # Retrieval sources
│   ├── WebRetriever.ts
│   ├── KnowledgeBaseRetriever.ts
│   ├── BM25Retriever.ts      # NEW: Elasticsearch keyword search
│   └── ImageRetriever.ts
├── search/                   # Search infrastructure
│   ├── ElasticsearchClient.ts
│   ├── DocumentIndexer.ts
│   └── HybridSearchFusion.ts
├── crawler/                  # Web crawler
│   ├── BaseCrawler.ts
│   ├── ContentExtractor.ts
│   ├── CrawlerScheduler.ts
│   ├── WebCrawler.ts
│   └── CrawlIndexer.ts
└── processing/               # Document processing
    ├── SemanticChunker.ts
    ├── ChunkEnricher.ts
    └── BatchEmbeddingService.ts
├── inference/                # Phase 2: LLM Inference
    ├── VLLMClient.ts         # Self-hosted vLLM client
    ├── ModelHealthMonitor.ts # Model health monitoring
    └── ModelOrchestrator.ts  # Intelligent model routing
├── streaming/                # Phase 2: Token-by-token streaming
    ├── TokenStreamer.ts      # Unified streaming interface
    ├── SSEFormatter.ts       # Server-Sent Events formatter
    ├── CitationStreamer.ts   # Citation interleaving
    └── KREStreamer.ts        # Main streaming orchestrator
├── validation/               # Phase 2: Hallucination mitigation
    ├── MultiPassGenerator.ts # Multi-pass generation
    ├── SelfConsistencyChecker.ts
    ├── FactVerifier.ts
    ├── CitationVerifier.ts
    └── ClaimExtractor.ts
├── reasoning/                # Phase 2: Multi-hop reasoning
    ├── QueryDecomposer.ts
    ├── SubQueryGenerator.ts
    ├── ContextFuser.ts
    └── HopTracker.ts
└── analytics/                # Phase 2: Analytics
    ├── HallucinationMeasurer.ts
    └── HallucinationTracker.ts
```

### Data Flow

1. **Query Normalization**: User query → NormalizedQuery
2. **Multi-Hop Detection** (Phase 2): Check if query requires multi-hop reasoning
3. **Retrieval**: Parallel retrieval from multiple sources
4. **Hybrid Fusion**: Combine BM25 + Vector results using RRF
5. **Context Building**: Build optimized context from chunks
6. **Multi-Pass Generation** (Phase 2): Generate multiple variants, check consistency
7. **Streaming** (Phase 2): Stream tokens with progressive citations
8. **Hallucination Mitigation** (Phase 2): Verify facts, check citations

## Adding New Retrievers

1. Create retriever class in `lib/kre/retrievers/`:

```typescript
import { ContextChunk } from '../types'

export class MyRetriever {
  async retrieve(query: string, options: any): Promise<ContextChunk[]> {
    // Implementation
    // IMPORTANT: Only return General domain chunks
    return chunks.map(chunk => ({
      ...chunk,
      metadata: {
        ...chunk.metadata,
        domain: 'general', // Enforce domain isolation
      },
    }))
  }
}
```

2. Add to `RetrievalOrchestrator`:

```typescript
import { MyRetriever } from './retrievers/MyRetriever'

export class RetrievalOrchestrator {
  private myRetriever: MyRetriever

  constructor() {
    this.myRetriever = new MyRetriever()
  }

  async retrieve(...) {
    // Add to promises array
    promises.push(
      withTimeout(
        this.myRetriever.retrieve(...).then(chunks => ({
          chunks,
          source: 'my-source' as const,
          executionTime: Date.now() - startTime,
        })),
        this.config.timeout,
        'MyRetriever'
      ).catch(error => ({
        chunks: [],
        source: 'my-source' as const,
        executionTime: Date.now() - startTime,
        error: error.message,
      }))
    )
  }
}
```

## Testing

### Run KRE Tests

```bash
# Phase 1 tests (offline/mocked)
npm run test:kre

# Extended tests (requires Docker services)
npm run test:kre:extended
```

### Run Phase 2 Tests

```bash
# Phase 2 integration tests
npm run test:kre -- tests/kre/phase2

# Specific Phase 2 test suites
npm run test:kre -- tests/kre/phase2/integration.test.ts
npm run test:kre -- tests/kre/phase2/hallucination.test.ts
npm run test:kre -- tests/kre/phase2/streaming.test.ts
npm run test:kre -- tests/kre/phase2/vllm.test.ts
```

### Test Coverage

```bash
npm run test:kre -- --coverage
```

Coverage threshold: 70% for KRE modules

## Debugging

### Enable Debug Logging

Set environment variable:
```bash
DEBUG_KRE=true
```

### Common Issues

1. **Elasticsearch not available**
   - Check if service is running: `curl http://localhost:9201/_cluster/health`
   - BM25 search will gracefully degrade (return empty results)

2. **Weaviate not available**
   - Check if service is running: `curl http://localhost:8081/v1/.well-known/ready`
   - Vector search will fall back to MongoDB vector store

3. **Redis connection failed**
   - Check if service is running: `docker ps | grep redis`
   - System will use in-memory cache fallback

## Domain Isolation

**CRITICAL**: All KRE code must enforce General domain isolation:

1. **API Routes**: Check `domain === 'general'` and return 403 for others
2. **Database Queries**: Always filter `domain: 'general'`
3. **Index Names**: Use domain-specific names (`kre-general-documents`)
4. **Code Comments**: Document domain isolation in code

Example:
```typescript
// Domain isolation: only process General domain
if (domain && domain !== 'general') {
  throw new Error('KRE is only for General domain')
}
```

## Performance Optimization

1. **Caching**: Use Redis cache for embeddings and query results
2. **Batch Processing**: Process documents in batches (32 at a time)
3. **Parallel Execution**: Retrievers run in parallel
4. **Connection Pooling**: Reuse database connections

## Phase 2 Features

### vLLM Integration

Self-hosted LLM inference for cost optimization:

```typescript
import { getVLLMClient } from '@/lib/kre/inference/VLLMClient'

const vllmClient = getVLLMClient()
const text = await vllmClient.generate('What is AI?', { temperature: 0.2 })
```

See `docs/kre/VLLM_SETUP.md` for setup instructions.

### Token-by-Token Streaming

Real-time answer generation with SSE:

```typescript
GET /api/kre/search/stream?query=test&domain=general
```

See `docs/kre/STREAMING_ARCHITECTURE.md` for architecture details.

### Multi-Pass Generation

Generates multiple answer variants and selects the best:

- Enabled by default if `KRE_MULTI_PASS_ENABLED=true`
- Automatically used when confidence < 0.8
- Generates 3 variants, checks self-consistency, verifies facts

### Multi-Hop Reasoning

Handles complex queries requiring multiple retrieval steps:

- Automatically detects multi-hop queries
- Decomposes into sub-queries
- Executes in dependency order
- Fuses contexts for final answer

### Hallucination Mitigation

Advanced validation to reduce hallucination rate:

- Sentence-level citation coverage tracking
- Fact verification against context
- Citation accuracy verification
- Metrics tracking and alerting

See `docs/kre/PHASE2_IMPLEMENTATION.md` for complete Phase 2 documentation.

## Deployment

See `docs/kre/PRODUCTION_CHECKLIST.md` for production deployment guidelines.
