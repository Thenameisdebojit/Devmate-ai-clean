# MongoDB Atlas Vector Search Setup Guide

This guide explains how to set up MongoDB Atlas Vector Search for the RAG system.

## Prerequisites

1. MongoDB Atlas account
2. A cluster with Vector Search enabled
3. Database and collection created: `rag_embeddings`

## Step 1: Create the Collection

The collection `rag_embeddings` will be created automatically when the first embedding is stored. However, you can create it manually:

```javascript
use your_database_name
db.createCollection("rag_embeddings")
```

## Step 2: Create Vector Search Index

1. Go to your MongoDB Atlas dashboard
2. Navigate to your cluster
3. Click on "Search" tab
4. Click "Create Search Index"
5. Select "JSON Editor"
6. Use the following index definition:

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 768,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "userId"
    },
    {
      "type": "filter",
      "path": "groupIds"
    },
    {
      "type": "filter",
      "path": "modality"
    }
  ]
}
```

7. Name the index: `rag_embeddings_index` (or use the value from `VECTOR_SEARCH_INDEX_NAME` env var)
8. Click "Create"

## Step 3: Verify Index Creation

The index creation may take a few minutes. You can check the status in the Atlas UI.

## Step 4: Environment Variables

Ensure these environment variables are set:

```env
VECTOR_SEARCH_INDEX_NAME=rag_embeddings_index
EMBEDDING_DIMENSION=768
EMBEDDING_PROVIDER=google
EMBEDDING_MODEL=text-embedding-004
GEMINI_API_KEY=your_gemini_api_key
```

## Troubleshooting

### Index Not Found Error

If you see "Vector search index not found" errors:

1. Verify the index name matches `VECTOR_SEARCH_INDEX_NAME`
2. Check that the index status is "Active" in Atlas
3. Ensure the index is on the correct collection (`rag_embeddings`)
4. The system will automatically fall back to cosine similarity if vector search is unavailable

### Dimension Mismatch

If embeddings have the wrong dimension:

1. Check `EMBEDDING_DIMENSION` matches your embedding model
2. Google `text-embedding-004` uses 768 dimensions
3. OpenAI `text-embedding-3-small` uses 1536 dimensions
4. Update the vector search index if you change dimensions

### Performance Issues

- Vector search works best with indexes
- Fallback cosine similarity is slower but works without Atlas
- Consider pagination for large result sets

## Testing

Test the vector search setup:

```bash
curl http://localhost:3000/api/rag/health
```

Check the `vectorStore` component status in the response.

## Alternative: Without Atlas Vector Search

The system will automatically fall back to cosine similarity calculation if:
- Vector search index is not available
- MongoDB Atlas Vector Search is not enabled
- Index creation fails

This fallback is slower but fully functional for smaller datasets.
