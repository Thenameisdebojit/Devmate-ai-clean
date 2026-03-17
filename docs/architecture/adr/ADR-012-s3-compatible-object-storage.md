# ADR-012: S3-Compatible Object Storage (MinIO/S3) for General Domain

## Status
Accepted

## Context
The general-domain RAG pipeline needs object storage for:
- **Raw crawled content**: HTML/PDF blobs before processing
- **Uploaded files**: User-uploaded PDFs and images (Phase 5)
- **Backups**: Exports, snapshot data
- **Large payloads**: Avoid storing large bodies in PostgreSQL or Redis

Existing app may use other storage; this decision applies to the **general domain backend** only.

## Decision
We will use **S3-compatible object storage**:
- **Local development**: **MinIO** (already in docker-compose as `kre-general-minio`, ports 9001 API / 9002 Console)
- **Staging/Production**: **AWS S3** (or MinIO self-hosted) with buckets dedicated to general domain (e.g. `kre-general-documents`, `kre-general-uploads`)
- **Access**: Application credentials via env (e.g. AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, S3_BUCKET); no keys in code
- **Naming**: Bucket/prefix naming includes `kre-general` or equivalent to isolate from other domains

## Consequences

### Positive
- **Compatibility**: Same API (S3) for local (MinIO) and AWS; easy to switch
- **Scalability**: No practical limit on object count or size for our use case
- **Cost**: Pay for storage and requests; cheaper than storing large blobs in DB
- **Phase 1 alignment**: Plan specifies MinIO (S3-compatible) and S3 in data layer

### Negative
- **Eventual consistency**: S3 is eventually consistent for overwrites; we design for that (e.g. versioned keys or ETag checks)
- **Operational**: Bucket policies, lifecycle rules, and access control to maintain

### Neutral
- **Encryption**: S3 server-side encryption (SSE-S3 or SSE-KMS) for production; MinIO supports server-side encryption

## Alternatives Considered

1. **PostgreSQL BLOB**: Rejected – degrades DB performance and backup size; not suitable for large files.
2. **NFS/shared disk**: Rejected – not portable; S3 is cloud-native and works with MinIO locally.
3. **Cloud-only (no MinIO)**: Rejected – we need local dev without AWS; MinIO is already in docker-compose.

## Implementation Notes
- MinIO is in `docker-compose.dev.yml`; health check and URLs documented in `docs/deployment/development-environment-setup.md`
- Backend services will receive bucket name and endpoint via env; use boto3 or equivalent with endpoint_url for MinIO
- General domain only; bucket naming and IAM (if AWS) must not grant access to other domains’ buckets
