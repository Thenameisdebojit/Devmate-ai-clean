# ADR-001: Use Docker Compose for Local Development Services

## Status
Accepted

## Context
The KRE (Knowledge Retrieval Engine) system for the General domain requires multiple supporting services:
- PostgreSQL for metadata storage
- Redis for caching and queue management
- MongoDB for existing database (consistency)
- Elasticsearch for BM25 keyword search
- Weaviate for vector search

Running these services locally requires complex setup and configuration. We need a consistent, reproducible development environment that:
1. Works across different operating systems
2. Can be started/stopped easily
3. Preserves data between restarts
4. Is isolated from production services

## Decision
We will use Docker Compose to orchestrate all local development services. All services will be:
- Prefixed with `kre-general-` to avoid conflicts with existing services
- Configured with health checks
- Using non-standard ports to avoid conflicts (e.g., PostgreSQL on 5433 instead of 5432)
- Storing data in named volumes for persistence

## Consequences

### Positive
- **Reproducibility**: Same environment for all developers
- **Isolation**: Services don't interfere with system-installed services
- **Easy Setup**: One command to start all services (`npm run dev:services`)
- **Data Persistence**: Volumes preserve data between restarts
- **Health Checks**: Automatic verification that services are ready

### Negative
- **Docker Dependency**: Requires Docker Desktop to be installed and running
- **Resource Usage**: Multiple containers consume memory and CPU
- **Port Conflicts**: Still possible if ports are already in use (mitigated by using non-standard ports)

### Neutral
- **Learning Curve**: Developers need basic Docker knowledge (minimal)
- **Maintenance**: Docker Compose file needs updates when services change

## Alternatives Considered

1. **Local Installation**: Install all services directly on the host
   - Rejected: Complex setup, OS-specific, hard to reproduce

2. **Kubernetes (minikube/k3d)**: Use local Kubernetes cluster
   - Rejected: Overkill for local development, higher resource usage

3. **Cloud Services**: Use managed services (AWS RDS, Elastic Cloud, etc.)
   - Rejected: Cost, latency, requires internet, not suitable for local dev

## Implementation Notes
- Docker Compose file: `docker-compose.dev.yml`
- Setup script: `scripts/dev-setup.sh` (Unix) and `scripts/dev-setup.ps1` (Windows)
- Teardown script: `scripts/dev-teardown.sh` (Unix) and `scripts/dev-teardown.ps1` (Windows)
- npm scripts: `dev:services`, `dev:stop`, `dev:reset`
