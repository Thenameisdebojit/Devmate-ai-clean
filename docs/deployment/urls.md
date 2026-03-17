# Local Service URLs – General Domain RAG

**After running** `bash setup.sh` **or** `make dev-up` **(**`docker-compose.dev.yml`**).**  
All services use the `kre-general-*` prefix. Scope: general domain only.

| Service | URL | Credentials / Notes |
|---------|-----|---------------------|
| **PostgreSQL** | `localhost:5433` | User: `kre_dev`, Password: `kre_dev_password`, DB: `kre_general_dev` |
| **Redis** | `localhost:6380` | No auth by default |
| **MongoDB** | `localhost:27018` | User: `kre_dev`, Password: `kre_dev_password` |
| **Elasticsearch** | http://localhost:9201 | No auth in dev (e.g. `curl http://localhost:9201/_cluster/health`) |
| **Weaviate** | http://localhost:8081 | Anonymous access enabled in dev (e.g. `curl http://localhost:8081/v1/.well-known/ready`) |
| **Text2Vec (Weaviate)** | http://localhost:8082 | Used by Weaviate for embeddings |
| **MinIO API** | http://localhost:9001 | Access key: `kre_dev`, Secret: `kre_dev_password` |
| **MinIO Console** | http://localhost:9002 | Same credentials as API |
| **Next.js app** | http://localhost:5000 | After `npm run dev` (see package.json) |
| **Backend PoC** | http://localhost:8001 | After `cd backend && poetry run uvicorn poc_app:app --port 8001` |

## Connection strings (for `.env.local`)

```bash
# General domain – use these for KRE and backend
DATABASE_URL=postgresql://kre_dev:kre_dev_password@localhost:5433/kre_general_dev
REDIS_URL=redis://localhost:6380
ELASTICSEARCH_URL=http://localhost:9201
WEAVIATE_URL=http://localhost:8081
# MinIO (S3-compatible)
S3_ENDPOINT=http://localhost:9001
S3_ACCESS_KEY=kre_dev
S3_SECRET_KEY=kre_dev_password
S3_BUCKET=kre-general
```

Do not commit `.env.local`. Copy from `.env.example` if present.
