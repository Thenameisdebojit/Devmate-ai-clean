# CI/CD Runbook – General Domain RAG

**Scope:** GitHub Actions workflows for this repo. General domain paths and backend; KRE and deploy workflows are separate.

---

## Workflows overview

| Workflow | Trigger | Purpose |
|----------|---------|---------|
| **kre-ci.yml** | PR/push to `lib/kre/**`, `app/api/kre/**`, `tests/kre/**` | Lint, test, security scan, build for KRE |
| **backend-ci.yml** | PR/push to `backend/**` or workflow file | Lint (Black, isort, Ruff) and pytest for general-domain backend |
| **deploy.yml** | Tags `v*`, workflow_dispatch | Build Docker image, deploy to staging/production |

Changes outside these paths do not trigger the respective workflow (path filters).

---

## When backend CI fails

### Lint & Format job

- **Black check failed:** Run `make backend-format` (or `cd backend && poetry run black .`) and commit.
- **isort check failed:** Run `make backend-format` (or `cd backend && poetry run isort .`) and commit.
- **Ruff check failed:** Fix reported issues; run `cd backend && poetry run ruff check .`. Ruff is non-blocking in CI (`|| true`) but should be fixed.

### Tests job

- **Poetry install failed:** Ensure `backend/pyproject.toml` and lockfile are valid. Locally run `cd backend && poetry lock --no-update && poetry install`.
- **Pytest failed:** Run `make backend-test` locally. Fix failing tests or environment (e.g. missing env vars for integration tests). Ensure new code under `backend/` is covered if you added features.
- **Import errors:** Run tests from repo root with backend as cwd: `cd backend && poetry run pytest tests/ -v`. Ensure all new modules are inside `backend/` or in `PYTHONPATH`.

### Both jobs

- **Set up Python failed:** Workflow uses Python 3.11. If you need a different version, update `backend-ci.yml` and `pyproject.toml` together.
- **Cache issues:** Delete the `poetry` cache in the workflow run (or in Actions cache settings) and re-run. Workflow uses `sn3/integrate-poetry` or pip + cache; if you use a different cache key, bump it to invalidate.

---

## When KRE CI fails

- **Lint/TypeScript:** Run `npm run lint` and `npx tsc --noEmit` at repo root.
- **Tests:** Run `npm run test:kre`. Fix failing tests in `tests/kre/` or fix code in `lib/kre/`, `app/api/kre/`.
- **Security (TruffleHog):** Do not commit secrets or API keys. Remove from history if already committed.
- **Build:** Run `npm run build`; fix any build errors in the Next.js app.

---

## When deploy workflow fails

- **Build and push:** Check Dockerfile and build logs. Ensure no missing files or broken `COPY` paths.
- **Deploy step:** Deploy commands are placeholders (TODO). Implement according to your hosting (e.g. kubectl, ECS, SSH).
- **Health check:** The workflow curls `/api/kre/health` after deploy. Ensure the app is up and that endpoint returns 200.

---

## Local validation before pushing

1. **Backend changes:** `make backend-lint` and `make backend-test`.
2. **KRE/frontend changes:** `npm run lint`, `npx tsc --noEmit`, `npm run test:kre`.
3. **Pre-commit (optional):** `pre-commit run --all-files` to catch format/lint issues.

---

## Adding a new workflow

- Use path filters so only relevant changes trigger the workflow.
- Do not duplicate secrets or steps that could affect other domains.
- Document the workflow in this runbook and in CONTRIBUTING.md.
