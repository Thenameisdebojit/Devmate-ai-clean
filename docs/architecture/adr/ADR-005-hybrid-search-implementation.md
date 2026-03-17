# ADR-005: Hybrid Search Implementation (BM25 + Vector Fusion)

## Status
Accepted

## Context
Dual-index search (Elasticsearch + Weaviate) provides both keyword and semantic search capabilities. We need a fusion algorithm to combine results from both indices into a single ranked list.

## Decision
We will use **Reciprocal Rank Fusion (RRF)** to combine BM25 and vector search results:

### Algorithm
- **Formula**: `RRF_score = Σ(1 / (k + rank_i))` where k=60 (standard constant)
- **Process**:
  1. Get top N results from BM25 (Elasticsearch)
  2. Get top N results from Vector (Weaviate)
  3. For each unique document, sum RRF scores from both lists
  4. Deduplicate by URL
  5. Sort by fused score (descending)
  6. Return top N results

### Implementation Details
- **k parameter**: 60 (standard value, balances between lists)
- **Deduplication**: By URL (case-insensitive)
- **Fallback**: If one index fails, use results from the other
- **Parallel Execution**: Query both indices in parallel for performance

## Consequences

### Positive
- **Improved Recall**: Combines strengths of both keyword and semantic search
- **Robust**: Works even if one index fails (graceful degradation)
- **Standard Algorithm**: RRF is well-researched and proven
- **Simple**: Easy to understand and implement

### Negative
- **Latency**: Slight increase due to dual queries (mitigated by parallel execution)
- **Complexity**: Need to maintain fusion logic
- **Tuning**: k parameter may need tuning for specific use cases

### Neutral
- **Memory**: No significant impact (results are small)
- **Scalability**: Scales with number of results (linear)

## Alternatives Considered

1. **Simple Concatenation**: Just combine and deduplicate
   - Rejected: Poor ranking, doesn't leverage relevance scores

2. **Weighted Linear Combination**: `score = α * BM25_score + β * Vector_score`
   - Rejected: Requires tuning weights, scores not directly comparable

3. **Learning-to-Rank**: Train ML model to combine results
   - Deferred: Too complex for Phase 1, can be added in Phase 2

4. **Borda Count**: Rank-based voting system
   - Rejected: Less effective than RRF for search

## Implementation Notes
- Fusion algorithm: `lib/kre/search/HybridSearchFusion.ts`
- Integration: `RetrievalOrchestrator` calls fusion after parallel retrieval
- Benchmarking: `tests/kre/benchmarks/hybrid-search.test.ts`
- k parameter: Configurable via environment variable (default: 60)
