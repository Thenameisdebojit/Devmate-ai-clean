# Redis Data Structures – General Domain RAG

**Scope:** General domain only. Use key prefix `kre-general:` (or configurable) to avoid collision with other domains (ADR-011).

**Redis:** Local dev `localhost:6380` (docker-compose); production ElastiCache or equivalent.

---

## Session store (Hash)

- **Key:** `kre-general:user:session:{session_id}`
- **Type:** HASH  
  - `user_id`, `created_at`, optional metadata
- **TTL:** 86400 (24 hours)  
- **Commands:** `HSET`, `HGETALL`, `EXPIRE`

---

## Rate limiting (Sorted set – sliding window)

- **Key:** `kre-general:rate_limit:{user_id}` (or API key)
- **Type:** SORTED SET  
  - Score: timestamp  
  - Member: request_id or timestamp
- **Logic:**  
  - `ZADD key timestamp member`  
  - `ZREMRANGEBYSCORE key 0 (now - window_seconds)`  
  - `ZCARD key` → if > limit, return 429  
- **Window:** e.g. 3600 (1 hour) for “100/hour” limit

---

## Query cache (String)

- **Key:** `kre-general:query_cache:{query_hash}`  
  - query_hash = e.g. SHA-256 of normalized query
- **Type:** STRING (JSON response body)
- **TTL:** 3600 (1 hour) or configurable  
- **Commands:** `SET key value EX 3600`, `GET key`

---

## Leaderboard (optional, Phase 2+)

- **Key:** `kre-general:user:query_count`
- **Type:** SORTED SET  
  - Score: count  
  - Member: user_id
- **Commands:** `ZADD`, `ZREVRANGE key 0 9 WITHSCORES` for top 10
