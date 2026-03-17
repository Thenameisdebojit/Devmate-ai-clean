# ADR-011: Redis for Cache and Rate Limiting (General Domain)

## Status
Accepted

## Context
The general-domain RAG backend needs:
- **Caching**: Query results (and possibly embeddings) to reduce latency and LLM cost
- **Rate limiting**: Per-user or per-API-key request limits (e.g. 100/hour free, 1000/hour pro)
- **Sessions**: Optional; JWT may be stateless, but session metadata can be stored in Redis
- **Leaderboards / real-time metrics**: Sorted sets for “top queries” or similar (Phase 2+)

Existing KRE may already use Redis; this ADR confirms Redis as the standard for the **general domain backend** and documents data structures.

## Decision
We will use **Redis 7.2** (or compatible) for:
- **Session store**: Hash per session (e.g. `user:session:{id}`); TTL 24h
- **Rate limiting**: Sliding window via sorted set (e.g. `rate_limit:{user_id}`); key = timestamp, score = timestamp; remove old entries, count with ZCARD
- **Query cache**: String key `query_cache:{query_hash}`; value = JSON response; TTL e.g. 1h
- **Optional**: Sorted set for user query counts (leaderboard)

Deployment: Already in docker-compose as `kre-general-redis` (port 6380). Staging/production: ElastiCache or equivalent. **General domain only**; key prefix `kre-general:` or similar to avoid collision with other domains.

## Consequences

### Positive
- **Low latency**: In-memory; ideal for cache and rate-limit checks
- **Rich structures**: Hash, sorted set, string support the patterns above
- **TTL**: Built-in expiry for cache and sessions
- **Proven**: Widely used for rate limiting and caching

### Negative
- **Volatile**: Data can be lost on restart unless AOF/RDB enabled; we accept this for cache and rate limits; critical state stays in PostgreSQL
- **Single-threaded**: One Redis instance has one thread; we scale by replica/cluster for high QPS

### Neutral
- **Cluster mode**: For production we may use Redis Cluster; client must support it

## Alternatives Considered

1. **In-memory in process**: Rejected – lost on restart; no cross-instance sharing for rate limits.
2. **Memcached**: Rejected – no sorted sets; Redis structures fit rate limiting and leaderboards better.
3. **Dedicated rate-limit service**: Rejected for Phase 1 – Redis is sufficient; we can add Kong or a dedicated service later if needed.

## Implementation Notes
- Redis URL from env (e.g. REDIS_URL or KRE_GENERAL_REDIS_URL)
- Key naming: prefix all keys with `kre-general:` (or configurable prefix) to isolate from other domains
- See Phase 1 plan for exact structures (HASH for session, ZADD for rate limit, SET for query cache)
