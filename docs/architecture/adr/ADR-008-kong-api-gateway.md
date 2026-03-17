# ADR-008: Kong as API Gateway (General Domain Backend)

## Status
Accepted

## Context
When the general-domain backend (FastAPI services) is deployed, we need a single entry point for:
- Rate limiting (per user/tier)
- JWT validation
- Request/response logging and tracing
- Load balancing across service replicas
- CORS and request size limits

The gateway must not replace or sit in front of existing Next.js API routes for other domains; it is for the **general domain backend** (Phase 2+ deployment).

## Decision
We will use **Kong** (open-source) as the API gateway for the general-domain backend services. Next.js continues to serve `app/api/*`; Kong is used when we expose backend services directly (e.g. from another client) or when we route a dedicated host/path to the backend.

- **Local dev**: Optional; developers can call FastAPI services directly or via Next.js proxy
- **Staging/Production**: Kong in front of backend services; Next.js can proxy to Kong or to services behind Kong

## Consequences

### Positive
- **Plugins**: Rate limiting, JWT, logging, request transformer out of the box
- **Performance**: Lua/OpenResty-based; low latency
- **Open source**: No vendor lock-in; self-hosted
- **Fits Phase 1 plan**: Explicitly called out in architecture (Kong API Gateway)

### Negative
- **Operational overhead**: Another component to deploy, monitor, and upgrade
- **Learning curve**: Kong config (YAML or DB) and plugin tuning

### Neutral
- **Alternative gateways** (Envoy, Traefik): Could be revisited if we standardize on a service mesh (e.g. Istio) later

## Alternatives Considered

1. **Next.js as sole gateway**: Rejected for backend – we want rate limiting and auth at the edge before hitting Next.js or backend.
2. **Envoy**: Rejected for now – more complex config; Kong is simpler for API-gateway use case.
3. **No gateway (direct to services)**: Rejected for production – rate limiting and auth would be duplicated in each service.

## Implementation Notes
- Kong configuration will live under `kubernetes/` or `terraform/` when we add it (Phase 2)
- Routes: e.g. `/api/v1/search` → search-service; `/api/v1/upload` → document-processor
- General domain only; do not route other domains through Kong unless we explicitly migrate them
