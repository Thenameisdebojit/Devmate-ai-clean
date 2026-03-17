# C4 Model – General Domain RAG Search Engine

**Scope:** General domain only. Other domains and their APIs are outside these diagrams.

---

## Level 1: System Context

```mermaid
flowchart LR
    subgraph Users
        user[User]
        admin[Admin]
    end
    subgraph General["General Domain RAG System"]
        rag[Search, RAG, Citations]
    end
    subgraph External
        llm[LLM APIs]
        web[Web / Crawl]
        auth[Auth]
    end
    user -->|Searches, uploads| rag
    admin -->|Crawl, metrics| rag
    rag -->|Generate| llm
    rag -->|Crawl, retrieve| web
    rag -->|Validate token| auth
```

**Elements:**
- **User / Admin** – Actors.
- **General Domain RAG System** – Single black box (Next.js + KRE + future backend services).
- **External:** LLM APIs, web/crawl sources, auth provider.

---

## Level 2: Containers

```mermaid
flowchart TB
    user[User]
    subgraph UI
        nextjs[Next.js App\n/api/kre/*]
    end
    subgraph Backend["Backend (Phase 2+)"]
        kong[Kong API Gateway]
        search[Search Service]
        retrieval[Retrieval Service]
        llm_svc[LLM Inference]
        citation[Citation Verifier]
    end
    subgraph Data
        pg[(PostgreSQL)]
        redis[(Redis)]
        weaviate[(Weaviate)]
        es[(Elasticsearch)]
        s3[S3 / MinIO]
    end
    user --> nextjs
    nextjs -.-> kong
    kong --> search
    search --> retrieval
    search --> llm_svc
    search --> citation
    retrieval --> weaviate
    retrieval --> es
    search --> pg
    search --> redis
    llm_svc -.-> s3
```

**Note:** Today, Next.js (KRE) implements search end-to-end; the "Backend" containers are the target state when we split services (Phase 2+).

---

## Level 3: Component – Search Service (Target)

```mermaid
flowchart LR
    subgraph SearchService["Search Service"]
        qh[Query Handler]
        agg[Result Aggregator]
        sw[Stream Writer]
    end
    retrieval[Retrieval Service]
    llm_svc[LLM Service]
    citation_svc[Citation Verifier]
    pg[(PostgreSQL)]
    redis[(Redis)]
    qh --> agg
    agg --> sw
    qh --> retrieval
    agg --> llm_svc
    agg --> citation_svc
    qh --> pg
    qh --> redis
```

---

## Data Flow: Search Query

```
User → Next.js (/api/kre/search or /search/stream)
  → KREEngine (lib/kre)
  → QueryNormalizer → RetrievalOrchestrator (BM25 + Weaviate + web)
  → ContextBuilder → GroundedGenerator (LLM)
  → Citation / Hallucination checks
  → Response (JSON or SSE) → User
```

---

## Data Flow: Document Indexing (Target)

```
Crawler / Upload → Raw HTML/PDF
  → Kafka: documents.raw (or queue)
  → Document Processor: extract → chunk → embed
  → Kafka: documents.processed
  → Indexer: write to Elasticsearch + Weaviate
  → Kafka: documents.indexed (optional)
```

---

## Deployment (Conceptual)

```mermaid
graph TB
    subgraph AWS
        subgraph EKS
            NEXT[Next.js pods]
            KONG[Kong]
            SEARCH[Search pods]
            RET[Retrieval pods]
            LLM[LLM pods]
        end
        RDS[(RDS PostgreSQL)]
        REDIS[(ElastiCache Redis)]
        S3[S3]
    end
    WEAVIATE[Weaviate on EKS or managed]
    ES[OpenSearch / ES on EKS]
    USER[Users]
    USER --> NEXT
    NEXT --> KONG
    KONG --> SEARCH
    SEARCH --> RET
    SEARCH --> LLM
    SEARCH --> RDS
    SEARCH --> REDIS
    RET --> WEAVIATE
    RET --> ES
    LLM --> S3
```

---

*See also: [kre-general-domain.md](kre-general-domain.md) for current KRE-focused diagram.*
