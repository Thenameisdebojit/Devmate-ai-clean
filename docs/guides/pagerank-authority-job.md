## General Domain Authority PageRank Job – Runbook (Sprint 5 – 2.2.1)

This guide explains how to run the general-domain authority PageRank batch job
and how it connects to search ranking.

---

### 1. What the job does

- Reads the **general-domain link graph** from the `links` table (see
  `docs/architecture/general-link-graph-schema.md`).
- Builds an in-memory directed graph of URLs.
- Runs a small PageRank power iteration to compute authority scores.
- Normalises scores to \[0,1].
- Writes scores into `documents.authority_score` for URLs seen in the graph.

The search service then uses `authority_score` via `authority_boost` inside
`apply_authority_and_freshness` to boost high-authority documents.

---

### 2. Script location

- Job module: `backend/services/authority_pagerank/job.py`
- Entry point: `run_pagerank_job() -> int`
  - Returns the number of `documents` rows updated.

You can run it directly as a script:

```bash
PYTHONPATH=<repo_root> python backend/services/authority_pagerank/job.py
```

Example output:

```text
Updated authority_score for 1234 document(s).
```

---

### 3. Configuration

The job uses the same Postgres DSN as the search service:

- `DATABASE_URL` – Postgres DSN
  - Default:
    `postgresql://kre_dev:kre_dev_password@localhost:5433/kre_general_dev`

Additional env vars:

- `AUTHORITY_DOMAIN` – filters `links.domain` (default: `"general"`).
- `AUTHORITY_PAGERANK_ITERATIONS` – PageRank iterations (default: `20`).
- `AUTHORITY_PAGERANK_DAMPING` – damping factor (default: `0.85`).

---

### 4. Schema prerequisites

1. `links` table:
   - Must exist with at least `source_url`, `target_url`, and `domain` columns.
   - Recommended indexes:
     - `idx_links_domain_source (domain, source_url)`
     - `idx_links_domain_target (domain, target_url)`

2. `documents` table:
   - Must contain `url` and `authority_score` columns (see
     `phase2-authority-freshness-general.md`).

If either table is missing, the job will fail; ensure migrations are applied
before running in any environment.

---

### 5. When and how often to run

- Typical cadence: **daily or weekly**, depending on crawl frequency.
- Run in an environment where:
  - `links` contains a reasonably up-to-date snapshot.
  - `documents` is the same database used by `search_service/scoring.py`.

Example (dev/staging):

```bash
export DATABASE_URL=postgresql://kre_dev:kre_dev_password@localhost:5433/kre_general_dev
export AUTHORITY_DOMAIN=general
PYTHONPATH=<repo_root> python backend/services/authority_pagerank/job.py
```

---

### 6. Monitoring & safety

Basic checks:

- Log the number of updated rows (already printed by the script).
- Optionally query a sample:

```sql
SELECT url, authority_score
FROM documents
ORDER BY authority_score DESC
LIMIT 20;
```

Operational notes:

- The current implementation is **single-node and in-memory**:
  - Suitable for Phase 2 scales (up to hundreds of thousands of edges).
  - For very large graphs (millions of edges), consider:
    - Running off-peak.
    - Using a snapshot of `links` (e.g. nightly copy).
    - Migrating to a dedicated graph/analytics system in later phases.

---

### 7. Testing

Unit tests:

- `backend/tests/test_authority_pagerank_job.py`:
  - Validates PageRank behaviour on a toy graph.
  - Checks normalisation logic.
  - Uses fake connections/cursors to test `_write_authority_scores`.
  - Ensures `run_pagerank_job` correctly wires loading, ranking, and writing.

Run:

```bash
pytest backend/tests/test_authority_pagerank_job.py -v
```

