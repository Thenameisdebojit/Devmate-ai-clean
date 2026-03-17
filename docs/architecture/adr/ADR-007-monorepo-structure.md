# ADR-007: Monorepo Structure for General Domain RAG

## Status
Accepted

## Context
The project contains:
- Next.js app (app/, lib/, components/) including KRE and other domains
- New general-domain backend (backend/ – Python/FastAPI)
- Mobile (future – Phase 4)
- Kubernetes, Terraform, docs

We need a clear repository layout that keeps general-domain work isolated and allows shared tooling (CI, docs, infra).

## Decision
We use a **monorepo** with a single repository and path-based structure:
- **backend/** – General domain Python services only; no other domain logic
- **app/**, **lib/** – Next.js and KRE (existing); general domain API routes under `app/api/kre/*`
- **docs/** – Architecture (adr/), API specs, deployment
- **scripts/** – Dev setup, seed, teardown (general domain scripts use kre-general-* prefix)
- **.github/workflows/** – Separate workflows: kre-ci.yml (existing), backend-ci.yml (backend/), deploy.yml (existing)

We do **not** split into multiple repositories (e.g. backend repo, frontend repo). Path filters in CI limit what runs on each change.

## Consequences

### Positive
- **Single source of truth**: One clone, one place for ADRs and API contracts
- **Simpler cross-cutting changes**: Docs and infra live with code
- **Shared tooling**: One Makefile, one setup.sh; Docker Compose covers all local services
- **Easier refactors**: Move code between app and backend without cross-repo PRs

### Negative
- **Larger CI footprint**: Multiple workflows; backend and frontend both run on some path changes if we broaden triggers
- **Repo size**: Grows over time; we mitigate with sparse checkout or path filters for clone depth

### Neutral
- **Ownership**: CODEOWNERS or path-based rules can still assign backend vs frontend reviewers

## Alternatives Considered

1. **Multi-repo (backend, frontend, mobile)**: Rejected – more overhead, harder to keep API contracts and docs in sync.
2. **Polyrepo with submodules**: Rejected – added complexity for little benefit at current team size.

## Implementation Notes
- Backend code lives only under `backend/`; do not put Python services under `lib/` or `app/`
- KRE and other domains remain under `app/api/` and `lib/`; general domain isolation is preserved (ADR-004)
- See CONTRIBUTING.md for scope and PR process
