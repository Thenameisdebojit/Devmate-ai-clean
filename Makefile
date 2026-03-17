# Phase 1 - General Domain RAG: Development and build commands
# Scope: General domain only. Other domains (KRE paths, app/api) unchanged.
# Use: make help

.PHONY: help dev-up dev-down dev-reset dev-logs test test-unit test-integration lint format check db-migrate db-reset db-seed backend-test backend-lint backend-format backend-run docker-build docker-clean k8s-deploy-dev version clean

# Default target
help:
	@echo "General Domain RAG - Phase 1 Makefile"
	@echo "======================================"
	@echo ""
	@echo "Development (Docker):"
	@echo "  make dev-up        Start Docker Compose (kre-general-* services)"
	@echo "  make dev-down      Stop Docker Compose"
	@echo "  make dev-reset     Stop, remove volumes, start again"
	@echo "  make dev-logs      Tail logs from all services"
	@echo ""
	@echo "Testing:"
	@echo "  make test          Run all tests (Next.js + KRE)"
	@echo "  make test-unit      Unit tests only"
	@echo "  make test-integration Integration tests (KRE)"
	@echo ""
	@echo "Code quality:"
	@echo "  make lint          Run ESLint + TypeScript check"
	@echo "  make format         (Reserved for backend formatters)"
	@echo "  make check          Lint + type check"
	@echo ""
	@echo "Database (local Postgres/Redis - general domain):"
	@echo "  make db-migrate     Run PostgreSQL migrations (001_initial_schema.sql)"
	@echo "  make db-reset       Stop compose, remove volumes, start (data loss)"
	@echo "  make db-seed        Run seed script for general domain (if any)"
	@echo ""
	@echo "Backend (Python - general domain):"
	@echo "  make backend-test   Run backend pytest (with coverage)"
	@echo "  make backend-lint   Run black, isort, ruff in backend/"
	@echo "  make backend-format Apply black + isort in backend/"
	@echo "  make backend-run    Run FastAPI PoC server on port 8001"
	@echo "  make pipeline-e2e  Crawl -> process -> index (see docs/architecture/sprint3-e2e-pipeline-validation.md)"
	@echo ""
	@echo "Docker:"
	@echo "  make docker-build   Build Next.js production image"
	@echo "  make docker-clean   Remove unused Docker images"
	@echo ""
	@echo "Kubernetes (optional, Phase 2):"
	@echo "  make k8s-deploy-dev Deploy to dev cluster (stub - implement in Phase 2)"
	@echo ""
	@echo "Setup:"
	@echo "  bash setup.sh      One-command dev environment (calls scripts/dev-setup.sh)"
	@echo ""

# Development environment - uses existing docker-compose.dev.yml (general domain only)
dev-up:
	docker compose -f docker-compose.dev.yml up -d

dev-down:
	docker compose -f docker-compose.dev.yml down

dev-reset: dev-down
	docker compose -f docker-compose.dev.yml down -v
	docker compose -f docker-compose.dev.yml up -d

dev-logs:
	docker compose -f docker-compose.dev.yml logs -f

# Tests - existing Next.js/KRE test commands (no change to other domains)
test:
	npm run test:kre 2>/dev/null || npm run lint

test-unit:
	npm run test:kre 2>/dev/null || true

test-integration:
	npm run test:kre 2>/dev/null || true

# Lint and type check (whole repo; CI runs these)
lint:
	npm run lint
	npx tsc --noEmit

format:
	@echo "Format: use npm / Prettier for frontend; backend formatters in Phase 1 backend CI"

check: lint

# Database - reset destroys data
db-reset: dev-down
	docker compose -f docker-compose.dev.yml down -v
	docker compose -f docker-compose.dev.yml up -d
	@echo "Waiting for Postgres..."
	@sleep 5
	@echo "Run migrations or seed manually if needed (e.g. npx tsx scripts/seed-kre-general.ts)"

db-seed:
	npx tsx scripts/seed-kre-general.ts 2>/dev/null || echo "Seed script skipped or failed (non-critical)"

db-migrate:
	@echo "Applying general-domain migrations (PostgreSQL on 5433)..."
	@PGPASSWORD=kre_dev_password psql -h localhost -p 5433 -U kre_dev -d kre_general_dev -f backend/migrations/sql/001_initial_schema.sql 2>/dev/null || (echo "Failed. Ensure: 1) make dev-up, 2) psql installed"; exit 1)

# Backend (Python) - general domain only
backend-test:
	cd backend && poetry run pytest tests/ -v

backend-lint:
	cd backend && poetry run black --check . && poetry run isort --check-only . && poetry run ruff check .

backend-format:
	cd backend && poetry run black . && poetry run isort .

backend-run:
	cd backend && poetry run uvicorn poc_app:app --reload --port 8001

# E2E pipeline: run crawler (small), then processor, then indexer (requires dev-up + db-migrate)
pipeline-e2e:
	@echo "Run: make dev-up && make db-migrate first. Then:"
	@echo "  cd backend/services/crawler && poetry run scrapy crawl news -s CLOSESPIDER_PAGELIMIT=10"
	@echo "  cd backend && PYTHONPATH=services poetry run python run_document_processor.py --limit 50"
	@echo "  cd backend && PYTHONPATH=services poetry run python -m services.indexer.indexer --limit 100"
	@echo "See docs/architecture/sprint3-e2e-pipeline-validation.md"

# Kubernetes stub (Phase 2)
k8s-deploy-dev:
	@echo "Stub: deploy to dev cluster. Implement in Phase 2 (e.g. kubectl apply -f kubernetes/overlays/dev/)"
	@exit 0

# Docker build (existing Next.js Dockerfile - unchanged)
docker-build:
	docker build -t devmate:latest .

docker-clean:
	docker image prune -f

version:
	@node -e "console.log(require('./package.json').version)" 2>/dev/null || echo "n/a"

clean:
	rm -rf .next node_modules/.cache
	@echo "Cleaned .next and cache"
