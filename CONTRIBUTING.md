# Contributing to Devmate

Thank you for contributing. This document covers development workflow and rules for the **General Domain RAG** work (Phase 1+) and how it coexists with the rest of the app.

## Scope: General Domain vs Other Domains

- **General domain** uses KRE and the RAG search engine. Code lives in:
  - `app/api/kre/*` – API routes (Next.js)
  - `lib/kre/*` – KRE engine, retrieval, streaming
  - `backend/` – Future Python/FastAPI services for general domain only
  - `docker-compose.dev.yml` – Local services prefixed with `kre-general-*`
- **Other domains** (web-dev, ml-ai, data-science, academic, etc.) use existing RAG and APIs. Do **not** change their behavior when working on general domain.
- **Isolation:** See `docs/architecture/adr/ADR-004-domain-isolation-strategy.md`. Never mix general-domain data or config with other domains.

## Development Setup (General Domain)

**First time?** Follow **[First-Time Developer Guide](docs/deployment/first-time-developer-guide.md)** for a step-by-step checklist (~15 min to running app + tests).

1. **One-command setup (Unix):** `bash setup.sh` (or `./scripts/dev-setup.sh`)
2. **Windows:** `.\scripts\dev-setup.ps1`
3. **Makefile:** From repo root, `make help` then e.g. `make dev-up`, `make dev-down`, `make test`, `make lint`, `make backend-test`
4. **Env:** Copy `.env.example` to `.env.local` and set KRE/LLM variables (see `docs/` for required vars). Do not commit `.env.local`.

## Code Style and Quality

- **Next.js/TypeScript:** ESLint and TypeScript checks must pass. Run `npm run lint` and `npx tsc --noEmit`.
- **KRE tests:** `npm run test:kre` – keep these green; do not break existing KRE or domain-isolation tests.
- **Backend (Python):** When editing `backend/`, use Black and isort; run tests with pytest. CI runs these on changes under `backend/`.

## Pull Request Process

1. Branch from `main`. Prefer short branches and small PRs.
2. Ensure CI passes (KRE CI for `lib/kre`, `app/api/kre`; backend CI for `backend/`).
3. Two approvals required for main (per project policy).
4. Do not merge if it changes behavior of **other domains** or removes domain checks. When in doubt, ask.

## Where to Document

- **Architecture decisions:** `docs/architecture/adr/` (ADR-NNN-title.md).
- **API contracts:** `docs/api/` (e.g. OpenAPI or markdown).
- **Deployment / ops:** `docs/deployment/` (e.g. `aws-architecture.md`, runbooks).
- **KRE-specific:** `docs/kre/`.

## Phase 1 Deliverables (Reference)

Phase 1 adds:

- Local dev environment (Docker Compose, MinIO, setup scripts, Makefile).
- `backend/` skeleton for future general-domain services.
- CI for backend and general-domain paths.
- Docs: AWS architecture, deployment, CONTRIBUTING.

All of this is scoped to the **general domain** and must not corrupt other domains or their API calls.
