# Weaviate HNSW Tuning Guide

## Overview

This document describes optimal HNSW (Hierarchical Navigable Small World) parameters for Weaviate vector search in the KRE General domain.

## HNSW Parameters

### Recommended Settings

For the KRE General domain, we recommend the following HNSW parameters:

```json
{
  "vectorIndexType": "hnsw",
  "vectorIndexConfig": {
    "skip": false,
    "cleanupIntervalSeconds": 300,
    "maxConnections": 16,
    "efConstruction": 128,
    "ef": 64,
    "vectorCacheMaxObjects": 1000000,
    "flatSearchCutoff": 40000
  }
}
```

### Parameter Descriptions

- **maxConnections (M)**: Maximum number of connections per node
  - Default: 64
  - Recommended: 16 (for KRE General domain)
  - Higher values improve recall but increase index size and query time
  - Lower values reduce memory usage and improve query speed

- **efConstruction**: Size of the candidate list during index construction
  - Default: 128
  - Recommended: 128 (for KRE General domain)
  - Higher values improve index quality but slow down indexing
  - Lower values speed up indexing but may reduce recall

- **ef**: Size of the candidate list during search
  - Default: 128
  - Recommended: 64 (for KRE General domain)
  - Higher values improve recall but slow down queries
  - Lower values speed up queries but may reduce recall

- **vectorCacheMaxObjects**: Maximum number of vectors to cache in memory
  - Default: 1000000
  - Recommended: 1000000 (for KRE General domain)
  - Adjust based on available RAM

- **flatSearchCutoff**: Use flat search for small collections
  - Default: 40000
  - Recommended: 40000
  - For collections < 40k vectors, flat search is faster

## Schema Configuration

When creating a Weaviate schema for KRE General domain, apply these settings:

```python
# Example Python configuration
schema = {
    "class": "KREGeneralDocument",
    "description": "KRE General domain documents",
    "vectorizer": "text2vec-transformers",
    "properties": [
        {
            "name": "content",
            "dataType": ["text"],
            "description": "Document content"
        },
        {
            "name": "title",
            "dataType": ["string"],
            "description": "Document title"
        },
        {
            "name": "url",
            "dataType": ["string"],
            "description": "Document URL"
        },
        {
            "name": "domain",
            "dataType": ["string"],
            "description": "Domain (always 'general')"
        }
    ],
    "vectorIndexConfig": {
        "skip": False,
        "cleanupIntervalSeconds": 300,
        "maxConnections": 16,
        "efConstruction": 128,
        "ef": 64,
        "vectorCacheMaxObjects": 1000000,
        "flatSearchCutoff": 40000
    }
}
```

## Performance Trade-offs

### High Recall (ef=128, M=32)
- Best for: Critical search accuracy requirements
- Trade-off: Slower queries, higher memory usage

### Balanced (ef=64, M=16) - **Recommended**
- Best for: General-purpose search (KRE General domain)
- Trade-off: Good balance of speed and accuracy

### High Speed (ef=32, M=8)
- Best for: Real-time search with lower accuracy requirements
- Trade-off: Lower recall, faster queries

## Monitoring

Monitor these metrics to optimize HNSW parameters:

1. **Query Latency**: P50, P95, P99
2. **Recall@10**: Percentage of relevant results in top 10
3. **Index Size**: Memory usage
4. **Index Build Time**: Time to build/update index

## Migration

To update existing Weaviate schema with new HNSW parameters:

1. **Backup existing data**
2. **Update schema configuration** (Weaviate will rebuild index)
3. **Monitor performance** after migration
4. **Adjust parameters** if needed based on metrics

## References

- [Weaviate HNSW Documentation](https://weaviate.io/developers/weaviate/concepts/vector-index#hnsw)
- [HNSW Paper](https://arxiv.org/abs/1603.09320)
