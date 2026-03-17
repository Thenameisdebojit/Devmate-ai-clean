# Phase 3 Implementation: Advanced Features

## Overview

Phase 3 adds advanced features to the General-domain KRE:
- Multi-turn conversation support
- Semantic query cache
- NLI-based fact verification
- Focus modes
- Related questions generation
- Frontend streaming integration

## Multi-Turn Conversations

### Architecture

- **ConversationManager**: Manages conversation threads in MongoDB
- **ConversationContextBuilder**: Builds conversation history for prompts
- **KREEngine Integration**: Accepts `conversationId` and uses history to enhance queries

### API Endpoints

- `POST /api/kre/conversation` - Create conversation
- `GET /api/kre/conversation` - List conversations
- `GET /api/kre/conversation/[id]` - Get conversation
- `DELETE /api/kre/conversation/[id]` - Delete conversation
- `PATCH /api/kre/conversation/[id]/title` - Update title

### Usage

```typescript
// Create conversation
const response = await fetch('/api/kre/conversation', {
  method: 'POST',
  body: JSON.stringify({ title: 'My Conversation' })
})

// Search with conversation
const searchResponse = await fetch('/api/kre/search', {
  method: 'POST',
  body: JSON.stringify({
    query: 'What is React?',
    conversationId: conversationId
  })
})
```

## Semantic Query Cache

### Overview

Caches query results based on semantic similarity (not exact match). Uses embeddings to find similar queries and reuse results.

### Configuration

- Similarity threshold: 0.85 (cosine similarity)
- Max cached queries per user/project: 50
- TTL: 1 hour (uses Redis `query-answer` layer)

### Implementation

- `SemanticQueryCache`: Generates embeddings for queries and finds similar cached queries
- Integrated into `KREEngine.search()` - checks semantic cache before retrieval

## NLI-Based Fact Verification

### Overview

Uses Natural Language Inference (NLI) to verify factual claims against context. More accurate than keyword matching.

### Implementation

- `NLIVerifier`: Uses Gemini 2.0 Flash to verify claims via entailment
- Integrated into `FactVerifier`: Replaces keyword matching with NLI
- Fallback: Keyword matching if NLI unavailable

### Configuration

- Enabled by default if `GOOGLE_AI_API_KEY` is set
- Can be disabled with `KRE_NLI_ENABLED=false`
- Confidence threshold: 0.6

## Focus Modes

### Available Modes

1. **academic**: Academic and scholarly sources with detailed citations
2. **technical**: Technical documentation and implementation details
3. **general**: Balanced search with standard citations (default)
4. **concise**: Brief answers with minimal citations

### API

- `GET /api/kre/focus-modes` - Get all available focus modes

### Usage

```typescript
const response = await fetch('/api/kre/search', {
  method: 'POST',
  body: JSON.stringify({
    query: 'What is machine learning?',
    focusMode: 'academic'
  })
})
```

## Related Questions

### Overview

Generates follow-up questions based on the answer and context.

### Implementation

- `RelatedQuestionsGenerator`: Uses Gemini 2.0 Flash to generate related questions
- Integrated into `KREEngine`: Generates questions after answer generation
- Fallback: Heuristic-based questions if LLM unavailable

### Configuration

- Enabled by default if `GOOGLE_AI_API_KEY` is set
- Can be disabled with `KRE_RELATED_QUESTIONS_ENABLED=false`
- Max questions: 3

## Frontend Streaming

### React Hook

`useKREStream` hook for Server-Sent Events (SSE) streaming:

```typescript
import { useKREStream } from '@/app/hooks/useKREStream'

function SearchComponent() {
  const { stream, answer, citations, confidence, isStreaming, error } = useKREStream()

  const handleSearch = () => {
    stream({
      query: 'What is React?',
      conversationId: conversationId,
      focusMode: 'general',
      onEvent: (event) => {
        console.log('Event:', event)
      },
      onComplete: (state) => {
        console.log('Complete:', state)
      },
      onError: (error) => {
        console.error('Error:', error)
      }
    })
  }

  return (
    <div>
      {isStreaming && <div>Streaming...</div>}
      {answer && <div>{answer}</div>}
      {citations.map(cite => (
        <a key={cite.chunk_id} href={cite.url}>{cite.url}</a>
      ))}
    </div>
  )
}
```

### Event Types

- `token`: Token-by-token answer streaming
- `citation`: Citation updates
- `confidence`: Confidence score updates
- `related_questions`: Related questions
- `done`: Stream complete
- `error`: Error occurred

## Analytics

### Hallucination Tracking

- Tracks NLI verification scores
- Tracks focus mode usage
- Daily statistics aggregation

### Metrics

- `nliVerificationScore`: NLI-based fact verification score (0-1)
- `focusMode`: Focus mode used for query
- `hallucinationRate`: Overall hallucination rate
- `citationCoverage`: Citation coverage percentage

## Configuration

### Environment Variables

```bash
# NLI Verification
KRE_NLI_ENABLED=true  # Enable NLI-based fact verification
GOOGLE_AI_API_KEY=...  # Required for NLI

# Related Questions
KRE_RELATED_QUESTIONS_ENABLED=true  # Enable related questions generation

# Semantic Cache
KRE_SEMANTIC_CACHE_ENABLED=true  # Enable semantic query cache
```

## Testing

### Unit Tests

```bash
npm run test:kre -- --testPathPattern=phase3
```

### Integration Tests

- Multi-turn conversation flow
- Semantic cache hit/miss
- NLI verification accuracy
- Focus mode application
- Related questions generation

## Performance

### Semantic Cache

- Reduces retrieval time for similar queries
- Average cache hit rate: ~30-40% for repeated topics
- Embedding generation: ~100-200ms per query

### NLI Verification

- Verification time: ~500-1000ms per claim
- Batch verification: Parallel processing for multiple claims
- Fallback to keyword matching: <10ms

### Related Questions

- Generation time: ~500-800ms
- Cached for similar queries
- Fallback to heuristics: <10ms

## Production Checklist

- [x] Multi-turn conversation support
- [x] Semantic query cache
- [x] NLI-based fact verification
- [x] Focus modes
- [x] Related questions generation
- [x] Frontend streaming hook
- [x] Analytics integration
- [x] Error handling and fallbacks
- [x] Documentation

## Next Steps

- A/B testing for focus modes
- Personalized focus mode recommendations
- Advanced conversation summarization
- Multi-language support for related questions
