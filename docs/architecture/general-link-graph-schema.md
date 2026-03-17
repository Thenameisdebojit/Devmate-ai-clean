## General Domain Link Graph Schema – Authority (PageRank) Job

**Scope:** General domain only. Defines the minimal relational schema used by the
authority PageRank batch job to compute `documents.authority_score`.

This schema is intentionally simple so it can be implemented in any Postgres
instance and populated by crawlers or offline jobs.

---

### 1. Tables

#### 1.1 `links`

Stores directed edges between pages in the general-domain corpus.

```sql
CREATE TABLE links (
  id           BIGSERIAL PRIMARY KEY,
  source_url   TEXT        NOT NULL,
  target_url   TEXT        NOT NULL,
  domain       TEXT        NOT NULL DEFAULT 'general',
  first_seen   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

**Recommended indexes:**

```sql
CREATE INDEX idx_links_domain_source ON links (domain, source_url);
CREATE INDEX idx_links_domain_target ON links (domain, target_url);
```

Notes:

- `domain` allows re-use of the same table for multiple domains (general,
  finance, etc.). The PageRank job filters by `domain = 'general'` by default.
- URLs should be normalised (lowercased host, stripped fragments, etc.) before
  insertion to avoid duplicates; this is handled by upstream crawlers.

#### 1.2 `documents` (existing Phase 1 schema)

We reuse the existing `documents` table as the sink for authority scores:

- `url TEXT PRIMARY KEY` – canonical URL of the document.
- `authority_score FLOAT` – authority score in \[0,1].
- `last_crawled TIMESTAMPTZ` – used by freshness scoring.

The PageRank job only **updates** `documents.authority_score` for URLs that
appear in the link graph.

---

### 2. Authority Score Semantics

- We compute a PageRank-like score \(PR(url)\) over the link graph restricted
  to `domain = 'general'`.
- Scores are normalised to \[0,1] by min/max scaling across all URLs seen in
  the run:
  - `min(PR) → 0.0`
  - `max(PR) → 1.0`
- The search service then maps this to a multiplicative boost via
  `authority_boost`:
  - `0.0 → 0.5` (penalise low-authority pages)
  - `1.0 → 1.5` (boost high-authority pages)

---

### 3. Job Responsibilities

The authority PageRank batch job:

1. Reads edges from `links` filtered by `domain` (default `"general"`).
2. Builds an in-memory directed graph of URLs.
3. Runs a small, configurable number of PageRank iterations (power method).
4. Normalises scores into \[0,1].
5. Updates `documents.authority_score` for URLs present in the graph.

The job is **idempotent** at the level of a given snapshot of `links`: running
it multiple times with the same `links` contents will overwrite
`documents.authority_score` with the same values.

---

### 4. Configuration

The batch job reads the following environment variables:

- `DATABASE_URL` – Postgres DSN (same as search service).
- `AUTHORITY_DOMAIN` – domain filter for `links.domain` (default `"general"`).
- `AUTHORITY_PAGERANK_ITERATIONS` – number of PageRank iterations (default `20`).
- `AUTHORITY_PAGERANK_DAMPING` – damping factor (default `0.85`).

---

### 5. Operational Notes

- For large graphs (millions of edges), you may:
  - Run the job off-peak (nightly/weekly).
  - Use a snapshot table or materialised view for `links` to avoid lock
    contention with live crawlers.
  - Consider sharding by domain if needed.
- The first implementation in this repo is lightweight and single-node, meant
  for **Phase 2** scale (hundreds of thousands of links). Future phases can
  migrate to a distributed graph engine if required.

