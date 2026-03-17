# ADR-006: Use FastAPI for General Domain Backend Services

## Status
Accepted

## Context
The Phase 1 plan introduces a Python backend for the general-domain RAG search engine (search service, retrieval service, LLM inference, citation verifier). We need a framework that:
- Supports async request handling for streaming and I/O-bound operations
- Provides automatic OpenAPI documentation
- Has strong typing (Pydantic) for request/response validation
- Is lightweight and has good performance for high-throughput search APIs

## Decision
We will use **FastAPI** for all new general-domain backend microservices (in `backend/`). Existing Next.js API routes (`app/api/kre/*`) remain; they may proxy to these services in a later phase.

## Consequences

### Positive
- **Async native**: Async/await for DB, cache, and external API calls
- **OpenAPI**: Auto-generated spec and Swagger UI
- **Performance**: On par with Node.js and Go for I/O-bound workloads
- **Type safety**: Pydantic models reduce validation bugs
- **Ecosystem**: Good fit with PyTorch/transformers for future ML services

### Negative
- **Smaller ecosystem** than Django; fewer batteries-included features
- **Two runtimes**: Node (Next.js) + Python (backend) to operate and deploy
- **Learning curve**: Team must know both if they only knew Node

### Neutral
- **Consistency**: KRE remains in TypeScript; only new general-domain backend services use FastAPI

## Alternatives Considered

1. **Django + DRF**: Rejected – sync by default, heavier; async support added later is less ergonomic.
2. **Flask/Quart**: Rejected – no built-in OpenAPI; Quart async but less adoption than FastAPI.
3. **Keep everything in Next.js**: Rejected – Python preferred for ML/embedding pipelines and future vLLM integration.

## Implementation Notes
- Backend skeleton: `backend/` with Poetry, `backend/services/` for each microservice
- First service to implement: search-service or retrieval-service (Phase 2)
- Do not replace or modify `app/api/kre/*`; general domain backend is additive
