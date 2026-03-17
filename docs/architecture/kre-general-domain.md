# KRE General Domain Architecture

## Overview

The Knowledge Retrieval Engine (KRE) is a Perplexity-grade RAG system designed exclusively for the **General domain**. It provides advanced search capabilities including hybrid search (BM25 + Vector), web crawling, and intelligent context building.

## Domain Isolation

**Critical**: KRE is **ONLY** for the General domain. Other domains (web-dev, ml-ai, data-science, academic, prompt-eng, app-generator) use the legacy RAG system via `/api/rag/search`.

### Isolation Mechanisms

1. **API Route Checks**: All KRE routes verify `domain === 'general'`
2. **Database Filtering**: All queries filter `domain: 'general'`
3. **Index Naming**: Separate indices (`kre-general-documents`, `GeneralDocument`)
4. **Code Separation**: All KRE code in `lib/kre/` directory

## Architecture Diagram

```mermaid
graph TB
    subgraph "User Interface"
        UI[General Domain UI]
    end
    
    subgraph "API Layer"
        KRE_API[POST /api/kre/search]
        KRE_STREAM[POST /api/kre/search/stream]
        KRE_CRAWL[POST /api/kre/crawl]
    end
    
    subgraph "KRE Engine Core"
        KRE_ENGINE[KREEngine]
        QUERY_NORM[QueryNormalizer]
        RETRIEVE_ORCH[RetrievalOrchestrator]
        CONTEXT_BUILDER[ContextBuilder]
        GROUNDED_GEN[GroundedGenerator]
    end
    
    subgraph "Retrieval Layer"
        WEB_RET[WebRetriever]
        KB_RET[KnowledgeBaseRetriever]
        BM25_RET[BM25Retriever]
        IMAGE_RET[ImageRetriever]
        HYBRID[HybridSearchFusion]
    end
    
    subgraph "Search Indices"
        ES[Elasticsearch<br/>kre-general-documents]
        WEAVIATE[Weaviate<br/>GeneralDocument]
        MONGO_VEC[MongoDB Vector Store<br/>domain: 'general']
    end
    
    subgraph "External Services"
        TAVILY[Tavily API]
        BRAVE[Brave API]
        BING[Bing API]
        LLM[LLM APIs<br/>OpenAI/Gemini]
    end
    
    subgraph "Storage"
        REDIS[Redis Cache]
        POSTGRES[PostgreSQL<br/>Metadata]
        MONGO[MongoDB<br/>Documents]
    end
    
    UI --> KRE_API
    UI --> KRE_STREAM
    KRE_API --> KRE_ENGINE
    KRE_STREAM --> KRE_ENGINE
    
    KRE_ENGINE --> QUERY_NORM
    KRE_ENGINE --> RETRIEVE_ORCH
    KRE_ENGINE --> CONTEXT_BUILDER
    KRE_ENGINE --> GROUNDED_GEN
    
    RETRIEVE_ORCH --> WEB_RET
    RETRIEVE_ORCH --> KB_RET
    RETRIEVE_ORCH --> BM25_RET
    RETRIEVE_ORCH --> IMAGE_RET
    
    WEB_RET --> TAVILY
    WEB_RET --> BRAVE
    WEB_RET --> BING
    
    BM25_RET --> ES
    KB_RET --> MONGO_VEC
    HYBRID --> ES
    HYBRID --> WEAVIATE
    
    KRE_ENGINE --> REDIS
    KRE_ENGINE --> POSTGRES
    KRE_ENGINE --> MONGO
    
    GROUNDED_GEN --> LLM
    
    style KRE_ENGINE fill:#4A90E2
    style ES fill:#F5A623
    style WEAVIATE fill:#F5A623
    style MONGO_VEC fill:#F5A623
```

## Data Flow

### Search Query Flow

```mermaid
sequenceDiagram
    participant User
    participant API as KRE API
    participant Engine as KREEngine
    participant Norm as QueryNormalizer
    participant Orch as RetrievalOrchestrator
    participant Hybrid as HybridSearchFusion
    participant ES as Elasticsearch
    participant WV as Weaviate
    participant Context as ContextBuilder
    participant Gen as GroundedGenerator
    participant LLM as LLM API
    
    User->>API: POST /api/kre/search
    API->>Engine: search(query, options)
    Engine->>Norm: normalize(query)
    Norm-->>Engine: NormalizedQuery
    
    Engine->>Orch: retrieve(query, normalizedQuery)
    
    par Parallel Retrieval
        Orch->>ES: BM25 search
        ES-->>Orch: BM25 results
        Orch->>WV: Vector search
        WV-->>Orch: Vector results
        Orch->>Hybrid: fuse(BM25, Vector)
        Hybrid-->>Orch: Fused results
    end
    
    Orch-->>Engine: ContextChunks[]
    
    Engine->>Context: build(chunks, query)
    Context-->>Engine: BuiltContext
    
    Engine->>Gen: generate(query, context)
    Gen->>LLM: API call
    LLM-->>Gen: Response
    Gen-->>Engine: GroundedAnswer
    
    Engine-->>API: KREResponse
    API-->>User: JSON response
```

## Component Details

### 1. KREEngine
- **Location**: `lib/kre/KREEngine.ts`
- **Purpose**: Main orchestration engine
- **Responsibilities**:
  - Query normalization
  - Retrieval orchestration
  - Context building
  - Answer generation
  - Caching and memory management

### 2. RetrievalOrchestrator
- **Location**: `lib/kre/RetrievalOrchestrator.ts`
- **Purpose**: Coordinate parallel retrieval from multiple sources
- **Sources**:
  - Web (Tavily, Brave, Bing)
  - Knowledge Base (MongoDB vector store)
  - BM25 (Elasticsearch)
  - Vector (Weaviate)
  - Images (Bing, Tavily)

### 3. HybridSearchFusion
- **Location**: `lib/kre/search/HybridSearchFusion.ts`
- **Purpose**: Combine BM25 and vector search results using RRF
- **Algorithm**: Reciprocal Rank Fusion (k=60)

### 4. ContextBuilder
- **Location**: `lib/kre/context/ContextBuilder.ts`
- **Purpose**: Build optimized context from retrieved chunks
- **Features**:
  - Deduplication
  - Credibility filtering
  - Relevance reranking
  - Context packing
  - Citation graph

### 5. GroundedGenerator
- **Location**: `lib/kre/generation/GroundedGenerator.ts`
- **Purpose**: Generate grounded answers with citations
- **Features**:
  - Hallucination prevention
  - Citation extraction
  - Confidence scoring
  - LLM fallback

## Index Schema

### Elasticsearch Index: `kre-general-documents`

```json
{
  "mappings": {
    "properties": {
      "title": {
        "type": "text",
        "analyzer": "standard",
        "boost": 2.0
      },
      "content": {
        "type": "text",
        "analyzer": "standard"
      },
      "url": {
        "type": "keyword"
      },
      "domain": {
        "type": "keyword"
      },
      "authorityScore": {
        "type": "float"
      },
      "publishedDate": {
        "type": "date"
      }
    }
  }
}
```

### Weaviate Collection: `GeneralDocument`

```json
{
  "class": "GeneralDocument",
  "vectorizer": "text2vec-transformers",
  "properties": [
    {
      "name": "content",
      "dataType": ["text"]
    },
    {
      "name": "title",
      "dataType": ["string"]
    },
    {
      "name": "url",
      "dataType": ["string"]
    },
    {
      "name": "domain",
      "dataType": ["string"]
    }
  ]
}
```

## Performance Targets

- **Search Latency**: P95 < 3 seconds
- **Recall@10**: 15%+ improvement vs. vector-only
- **Crawler Throughput**: 1000+ URLs/day
- **Cache Hit Rate**: > 50% for common queries

## Security Considerations

1. **API Key Management**: All API keys stored in environment variables
2. **Rate Limiting**: Implemented at API gateway level
3. **Domain Isolation**: Strict checks prevent cross-domain access
4. **Input Validation**: All queries sanitized before processing
5. **Admin Endpoints**: Crawler endpoints require admin authentication

## Future Enhancements (Phase 2+)

- Multi-hop reasoning
- Advanced hallucination mitigation (<20% target)
- Self-consistency checking
- Graph RAG
- Specialized domain indices
