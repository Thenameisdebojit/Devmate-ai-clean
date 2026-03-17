# KRE Search API Documentation

## Overview

The KRE (Knowledge Retrieval Engine) API provides advanced search capabilities for the **General domain only**. All endpoints check domain isolation and return 403 for non-General domains.

**Base URL**: `/api/kre`

## Authentication

All endpoints require authentication via JWT token in the `Authorization` header:

```
Authorization: Bearer <jwt_token>
```

## Endpoints

### 1. POST /api/kre/search

Search using the Knowledge Retrieval Engine.

#### Request

```json
{
  "query": "What is quantum computing?",
  "projectId": "optional-project-id",
  "domain": "general",
  "format": "all"
}
```

**Parameters**:
- `query` (string, required): Search query
- `projectId` (string, optional): Project ID for context
- `domain` (string, optional): Must be "general" or omitted (defaults to "general")
- `format` (string, optional): Response format - `"text"`, `"pdf"`, `"images"`, or `"all"` (default: `"all"`)

#### Response (200 OK)

```json
{
  "success": true,
  "query": "What is quantum computing?",
  "answer": {
    "answer": "Quantum computing is a type of computation... [1][2]",
    "citations": [
      {
        "chunk_id": 1,
        "source": "web",
        "url": "https://example.com/quantum-computing",
        "title": "Introduction to Quantum Computing",
        "snippet": "...",
        "confidence": 0.95
      }
    ],
    "confidence": 0.92,
    "followups": [
      "How does quantum computing differ from classical computing?",
      "What are the applications of quantum computing?"
    ]
  },
  "context": {
    "sources": {
      "web": 12,
      "kb": 3,
      "workspace": 0,
      "image": 5
    },
    "citations": [...],
    "confidence": 0.85
  },
  "multimodal": {
    "text": "...",
    "pdf": "base64-encoded-pdf",
    "images": [...]
  },
  "apiKeyStatus": {
    "tavily": true,
    "brave": false,
    "hasWebSearch": true
  }
}
```

#### Error Responses

**400 Bad Request**: Invalid query
```json
{
  "error": "Query is required"
}
```

**401 Unauthorized**: Not authenticated
```json
{
  "error": "Not authenticated"
}
```

**403 Forbidden**: Domain not allowed
```json
{
  "error": "KRE is only available for General domain"
}
```

**503 Service Unavailable**: KRE disabled
```json
{
  "error": "KRE is disabled"
}
```

---

### 2. POST /api/kre/search/stream

Stream search results progressively using Server-Sent Events (SSE).

#### Request

Same as `/api/kre/search` but response is streamed.

#### Response (200 OK)

Content-Type: `text/event-stream`

```
event: token
data: {"type": "token", "content": "Quantum"}

event: token
data: {"type": "token", "content": " computing"}

event: citation
data: {"type": "citation", "id": 1, "title": "Introduction to Quantum Computing", "url": "https://example.com/quantum-computing"}

event: done
data: {"type": "done"}
```

**Event Types**:
- `token`: Streaming text token
- `citation`: Citation information
- `done`: Stream complete

---

### 3. GET /api/kre/health

Health check endpoint for KRE system.

#### Response (200 OK)

```json
{
  "status": "healthy",
  "kreEnabled": true,
  "services": {
    "elasticsearch": true,
    "weaviate": true,
    "redis": true,
    "mongodb": true
  },
  "timestamp": "2026-01-31T12:00:00Z"
}
```

#### Response (503 Service Unavailable)

```json
{
  "status": "unhealthy",
  "kreEnabled": false,
  "services": {
    "elasticsearch": false,
    "weaviate": true,
    "redis": true,
    "mongodb": true
  },
  "timestamp": "2026-01-31T12:00:00Z"
}
```

---

### 4. POST /api/kre/crawl

Trigger web crawler to index URLs (Admin only).

#### Request

```json
{
  "urls": [
    "https://example.com/article1",
    "https://example.com/article2"
  ],
  "maxPages": 100,
  "domain": "general"
}
```

**Parameters**:
- `urls` (string[], required): Seed URLs to crawl
- `maxPages` (number, optional): Maximum pages to crawl (default: 100)
- `domain` (string, optional): Must be "general" (default: "general")

#### Response (202 Accepted)

```json
{
  "status": "started",
  "crawlId": "crawl-12345",
  "urlsQueued": 2,
  "estimatedTime": 300
}
```

#### Error Responses

**401 Unauthorized**: Not authenticated
```json
{
  "error": "Not authenticated"
}
```

**403 Forbidden**: Not admin or domain not allowed
```json
{
  "error": "Admin access required"
}
```

---

### 5. GET /api/kre/crawl/status

Get crawler status (Admin only).

#### Request

Query parameters:
- `crawlId` (string, optional): Specific crawl ID, or latest if omitted

#### Response (200 OK)

```json
{
  "crawlId": "crawl-12345",
  "status": "running",
  "urlsCrawled": 45,
  "urlsQueued": 55,
  "urlsIndexed": 40,
  "errors": 2,
  "startTime": "2026-01-31T12:00:00Z",
  "estimatedCompletion": "2026-01-31T12:05:00Z"
}
```

**Status Values**:
- `queued`: Crawl queued but not started
- `running`: Crawl in progress
- `completed`: Crawl finished successfully
- `failed`: Crawl failed
- `paused`: Crawl paused

---

## Rate Limiting

All endpoints are rate-limited:
- **Free tier**: 100 requests/hour
- **Pro tier**: 1000 requests/hour

Rate limit headers:
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 45
X-RateLimit-Reset: 1675000000
```

**429 Too Many Requests** response:
```json
{
  "error": "Rate limit exceeded",
  "retryAfter": 60
}
```

## Domain Isolation

**Critical**: All KRE endpoints enforce domain isolation:

1. If `domain` parameter is provided and not `"general"`, returns 403
2. All data operations filter `domain: 'general'`
3. All indices/collections are domain-specific

## Error Codes

| Code | Description |
|------|-------------|
| 400 | Bad Request - Invalid parameters |
| 401 | Unauthorized - Missing or invalid token |
| 403 | Forbidden - Domain not allowed or insufficient permissions |
| 404 | Not Found - Resource not found |
| 429 | Too Many Requests - Rate limit exceeded |
| 500 | Internal Server Error - Server error |
| 503 | Service Unavailable - KRE disabled or service down |

## Examples

### cURL

```bash
# Search
curl -X POST http://localhost:5000/api/kre/search \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "What is quantum computing?",
    "domain": "general"
  }'

# Stream search
curl -X POST http://localhost:5000/api/kre/search/stream \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "What is quantum computing?",
    "domain": "general"
  }'

# Health check
curl http://localhost:5000/api/kre/health
```

### JavaScript/TypeScript

```typescript
// Search
const response = await fetch('/api/kre/search', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    query: 'What is quantum computing?',
    domain: 'general',
  }),
});

const data = await response.json();

// Stream search
const eventSource = new EventSource('/api/kre/search/stream', {
  headers: {
    'Authorization': `Bearer ${token}`,
  },
});

eventSource.onmessage = (event) => {
  const data = JSON.parse(event.data);
  if (data.type === 'token') {
    console.log(data.content);
  }
};
```

## OpenAPI Specification

See `docs/api/kre-search-api.openapi.yaml` for complete OpenAPI 3.0 specification.
