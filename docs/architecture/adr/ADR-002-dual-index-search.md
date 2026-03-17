# ADR-002: Enhance KRE with Dual-Index Search (Elasticsearch + Weaviate)

## Status
Accepted

## Context
The current KRE system uses vector search (via MongoDB vector store) for semantic similarity. However, keyword-based search (BM25) is often more effective for:
- Exact term matching
- Proper nouns and technical terms
- Queries with specific keywords
- Cases where semantic similarity fails

Research shows that hybrid search (combining BM25 and vector search) improves recall@10 by 15-20% compared to vector-only search.

## Decision
We will implement a dual-index search architecture:
1. **Elasticsearch** for BM25 keyword search
   - Index name: `kre-general-documents` (domain-specific)
   - Fields: `title`, `content`, `url`, `domain`, `authorityScore`, `publishedDate`
   - Boosting: `title^2`, `content^1`

2. **Weaviate** for vector search (alternative to MongoDB vector store)
   - Collection: `GeneralDocument` (domain-specific)
   - Vectorizer: `text2vec-transformers`
   - Distance metric: cosine

3. **Hybrid Fusion**: Use Reciprocal Rank Fusion (RRF) to combine results
   - Formula: `RRF_score = Σ(1 / (k + rank_i))` where k=60
   - Deduplicate by URL
   - Re-rank by fused score

## Consequences

### Positive
- **Improved Recall**: 15-20% better recall@10 vs. vector-only
- **Better Keyword Matching**: Handles exact term queries better
- **Domain Isolation**: Separate indices for General domain only
- **Flexibility**: Can use either index independently if one fails

### Negative
- **Complexity**: Two search systems to maintain
- **Resource Usage**: Elasticsearch requires significant memory (512MB+)
- **Synchronization**: Need to keep both indices in sync
- **Latency**: Slight increase due to dual queries (mitigated by parallel execution)

### Neutral
- **Learning Curve**: Team needs to understand both systems
- **Cost**: Additional infrastructure (mitigated by using Docker Compose locally)

## Alternatives Considered

1. **Vector-Only (Current)**: Keep only vector search
   - Rejected: Lower recall, poor keyword matching

2. **BM25-Only**: Use only Elasticsearch
   - Rejected: Loses semantic understanding, poor for conceptual queries

3. **MongoDB Atlas Search**: Use MongoDB's built-in search
   - Rejected: Less flexible, vendor lock-in, higher cost

4. **Pinecone + Elasticsearch**: Use managed vector DB
   - Rejected: Cost, vendor lock-in, overkill for local dev

## Implementation Notes
- Elasticsearch client: `lib/kre/search/ElasticsearchClient.ts`
- Document indexer: `lib/kre/search/DocumentIndexer.ts`
- BM25 retriever: `lib/kre/retrievers/BM25Retriever.ts`
- Hybrid fusion: `lib/kre/search/HybridSearchFusion.ts`
- Integration: Update `RetrievalOrchestrator` to use hybrid search
