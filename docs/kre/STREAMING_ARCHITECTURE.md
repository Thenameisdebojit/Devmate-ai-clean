# Streaming Architecture

## Overview

Phase 2 implements token-by-token streaming for real-time answer generation with progressive citation rendering.

## Architecture

```
User Request
    ↓
/api/kre/search/stream (SSE endpoint)
    ↓
KREStreamer.streamSearchTokenByToken()
    ↓
Query Normalization → Retrieval → Context Building
    ↓
TokenStreamer.streamGeneration()
    ↓
Model (vLLM/OpenAI/Gemini) → Token Stream
    ↓
CitationStreamer.processStream()
    ↓
SSE Formatter → Client
```

## Components

### TokenStreamer

Unified interface for token-by-token streaming from any LLM provider:

```typescript
async* streamGeneration(prompt: string, model: ModelConfig): AsyncGenerator<TokenEvent>
```

**Supported Providers:**
- vLLM: Server-Sent Events stream
- OpenAI: `stream: true` in chat completions
- Gemini: `generateContentStream()`

### CitationStreamer

Interleaves citations with token stream:

```typescript
async* processStream(tokenStream: AsyncGenerator<TokenEvent>): AsyncGenerator<CitationStreamEvent>
```

**Features:**
- Detects citation markers `[1]`, `[2]` in real-time
- Resolves citation references from context chunks
- Emits citation events alongside token events

### SSEFormatter

Formats events as Server-Sent Events:

```typescript
SSEFormatter.format({ event: 'token', data: { token: 'hello' } })
// Output: "event: token\ndata: {\"token\":\"hello\"}\n\n"
```

## Event Types

### Token Events
```json
{
  "event": "token",
  "data": {
    "token": "hello",
    "done": false
  }
}
```

### Citation Events
```json
{
  "event": "citation",
  "data": {
    "citation": {
      "chunk_id": 1,
      "source": "kb",
      "url": "https://example.com/1"
    }
  }
}
```

### Done Event
```json
{
  "event": "done",
  "data": {
    "success": true
  }
}
```

## Client Usage

```javascript
const eventSource = new EventSource('/api/kre/search/stream?query=test&domain=general')

eventSource.addEventListener('token', (e) => {
  const data = JSON.parse(e.data)
  appendToken(data.token)
})

eventSource.addEventListener('citation', (e) => {
  const data = JSON.parse(e.data)
  renderCitation(data.citation)
})

eventSource.addEventListener('done', () => {
  eventSource.close()
})
```

## Performance

- **First Token Latency**: < 100ms (target)
- **Token Throughput**: Varies by model (vLLM: ~50 tokens/s, OpenAI: ~30 tokens/s)
- **Citation Resolution**: < 10ms per citation

## Domain Isolation

Streaming is only enabled for General domain:
- `/api/kre/search/stream` checks `domain === 'general'`
- All retrieved chunks must have `domain === 'general'`
