# First-Time Developer Guide – General Domain RAG

**Goal:** Get from clone to “running app + passing tests” in under 15 minutes.  
**Scope:** General domain development (Docker services, Next.js, optional backend). Other domains are unchanged.

---

## Prerequisites

- **Git** – clone the repo
- **Node.js 20** – for Next.js (check: `node -v`)
- **Docker Desktop** – for local services (PostgreSQL, Redis, Weaviate, etc.)
- **npm** – comes with Node (check: `npm -v`)
- **Optional:** **Poetry** (for `backend/`), **psql** (for DB migrations)

---

## Checklist (in order)

### 1. Clone and install app dependencies

```bash
git clone <repo-url>
cd Devmate-ai
npm install
```

### 2. Start local services (general domain)

**Unix/macOS:**

```bash
bash setup.sh
```

**Windows (PowerShell):**

```powershell
.\scripts\dev-setup.ps1
```

Wait until all services report “Ready” (PostgreSQL, Redis, MongoDB, Elasticsearch, Weaviate, MinIO). If any timeout, see [troubleshooting](troubleshooting.md).

### 3. Environment variables

- Copy `.env.example` to `.env.local` (if the file exists).
- Set at least:
  - `KRE_ENABLED=true`
  - `ELASTICSEARCH_URL=http://localhost:9201`
  - `WEAVIATE_URL=http://localhost:8081`
- For search/LLM: set one of `OPENAI_API_KEY`, `GEMINI_API_KEY`, or `ANTHROPIC_API_KEY` (see main README).
- Do not commit `.env.local`.

### 4. (Optional) Run DB migrations

If you have `psql` and want the general-domain schema:

```bash
make db-migrate
```

Or run the SQL manually: see [backend/migrations/README.md](../../backend/migrations/README.md).

### 5. Run the Next.js app

```bash
npm run dev
```

Open http://localhost:5000. Use the **General** domain to try KRE search (once an LLM key is set).

### 6. Run tests

**Frontend / KRE:**

```bash
npm run lint
npx tsc --noEmit
npm run test:kre
```

**Backend (optional):**

```bash
make backend-test
```

(or `cd backend && poetry install && poetry run pytest tests/ -v`)

### 7. (Optional) Pre-commit hooks

```bash
pip install pre-commit   # or: pipx install pre-commit
pre-commit install
```

Pre-commit will run Black/isort/Ruff on Python files under `backend/` when you commit.

---

## Quick reference

| Task | Command |
|------|---------|
| Start services | `bash setup.sh` or `make dev-up` |
| Stop services | `make dev-down` |
| View logs | `make dev-logs` |
| Run migrations | `make db-migrate` |
| Backend tests | `make backend-test` |
| Backend PoC server | `make backend-run` (port 8001) |
| All Makefile targets | `make help` |

---

## Success criteria

You’re done when:

- [ ] Docker services are healthy (after `setup.sh` or `make dev-up`)
- [ ] `npm run dev` starts the app and you can open http://localhost:5000
- [ ] `npm run lint` and `npm run test:kre` pass (or are skipped if no KRE tests)
- [ ] If you use the backend: `make backend-test` passes

---

## Where to go next

- **Architecture:** [Phase 1 Final Architecture](../../architecture/phase1-final-architecture-specification.md), [C4 diagrams](../../architecture/c4-general-domain-rag.md)
- **APIs:** [General Domain RAG API v1](../../api/general-domain-rag-api-v1.openapi.yaml), [KRE Search API](../../api/kre-search-api.openapi.yaml)
- **Deployment:** [Development environment setup](development-environment-setup.md), [URLs](urls.md), [Troubleshooting](troubleshooting.md), [CI/CD runbook](ci-cd-runbook.md)
- **Contributing:** [CONTRIBUTING.md](../../CONTRIBUTING.md) (scope, PR process, general vs other domains)
