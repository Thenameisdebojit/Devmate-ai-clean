# ADR-004: Domain Isolation Strategy (General vs. Other Domains)

## Status
Accepted

## Context
The Devmate application supports multiple domains:
- **General**: Uses KRE (Knowledge Retrieval Engine)
- **web-dev, ml-ai, data-science, academic, prompt-eng, app-generator**: Use legacy RAG system

We need to ensure that:
1. KRE is ONLY used for General domain
2. Other domains continue using legacy RAG system
3. No cross-domain data leakage
4. API routes are protected

## Decision
We will implement a multi-layer domain isolation strategy:

### 1. API Route Isolation
- KRE routes (`/api/kre/*`) check `domain === 'general'` and return 403 for other domains
- Existing routes (`/api/rag/search`, `/api/chat`) remain unchanged for other domains
- Example: `app/api/kre/search/route.ts` already has this check

### 2. Database/Index Isolation
- **Elasticsearch**: Index name `kre-general-documents` (domain-specific)
- **Weaviate**: Collection `GeneralDocument` (domain-specific)
- **MongoDB**: All KRE queries filter `domain: 'general'`
- **Redis**: Keys prefixed with `kre-general-` for KRE data

### 3. Code Isolation
- All KRE code in `lib/kre/` directory
- All KRE components check domain before processing
- No shared state between KRE and legacy RAG
- Separate configuration (`lib/kre/config.ts`)

### 4. Testing Isolation
- Integration tests verify domain isolation
- Test that other domains cannot access KRE endpoints
- Test that KRE only processes General domain data

## Consequences

### Positive
- **Clear Separation**: No confusion about which system handles which domain
- **Safety**: Prevents accidental cross-domain data access
- **Maintainability**: Easier to understand and modify
- **Testing**: Can test isolation explicitly

### Negative
- **Code Duplication**: Some logic may be duplicated (acceptable trade-off)
- **Complexity**: Need to maintain two systems (legacy RAG + KRE)
- **Migration Path**: Future migration of other domains to KRE requires careful planning

### Neutral
- **Performance**: No significant impact (domain checks are fast)
- **Storage**: Separate indices use more storage (acceptable)

## Alternatives Considered

1. **Single System**: Migrate all domains to KRE immediately
   - Rejected: Too risky, breaks existing functionality, requires extensive testing

2. **Feature Flags**: Use feature flags to switch domains to KRE
   - Rejected: Too complex, hard to maintain, risk of accidental activation

3. **Namespace Isolation**: Use namespaces/prefixes for all data
   - Partially adopted: We use prefixes for indices/collections, but also explicit domain checks

## Implementation Notes
- API route checks: `app/api/kre/search/route.ts` (line 46-50)
- Knowledge base retriever: `lib/kre/retrievers/KnowledgeBaseRetriever.ts` (line 53: `domain: 'general'`)
- Elasticsearch index: `kre-general-documents`
- Weaviate collection: `GeneralDocument`
- Integration tests: `tests/kre/integration/domain-isolation.test.ts`
