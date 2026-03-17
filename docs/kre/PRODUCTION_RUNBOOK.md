# KRE Production Runbook

## Overview

This runbook provides operational procedures for running the General-domain KRE in production.

## Pre-Deployment Checklist

### Infrastructure

- [ ] Docker containers configured with resource limits
- [ ] Redis cluster configured for high availability
- [ ] MongoDB replica set configured
- [ ] Elasticsearch cluster configured
- [ ] Weaviate cluster configured
- [ ] Load balancer configured with health checks
- [ ] Monitoring and alerting configured (Prometheus, Grafana, Sentry)

### Environment Variables

```bash
# Core Configuration
KRE_ENABLED=true
KRE_DOMAIN=general

# API Keys
GOOGLE_AI_API_KEY=...
OPENAI_API_KEY=...
TAVILY_API_KEY=...
BRAVE_API_KEY=...

# Feature Flags
KRE_NLI_ENABLED=true
KRE_RELATED_QUESTIONS_ENABLED=true
KRE_MULTI_HOP_ENABLED=true
KRE_MULTI_PASS_ENABLED=true

# Performance
KRE_CACHE_TTL=3600
KRE_MAX_CHUNKS=50
KRE_SEMANTIC_CACHE_ENABLED=true

# Rate Limiting
KRE_RATE_LIMIT_ENABLED=true
KRE_RATE_LIMIT_FREE=10
KRE_RATE_LIMIT_PREMIUM=100

# Monitoring
SENTRY_DSN=...
PROMETHEUS_ENABLED=true
```

## Deployment

### Docker Compose

```bash
docker-compose -f docker-compose.prod.yml up -d
```

### Health Checks

```bash
# Check KRE health
curl http://localhost:5000/api/kre/health

# Check metrics
curl http://localhost:5000/api/kre/metrics
```

### Verification

1. Test search endpoint:
```bash
curl -X POST http://localhost:5000/api/kre/search \
  -H "Content-Type: application/json" \
  -d '{"query": "What is React?", "domain": "general"}'
```

2. Test streaming endpoint:
```bash
curl "http://localhost:5000/api/kre/search/stream?query=What%20is%20React?&domain=general"
```

## Monitoring

### Monitoring stack (Sprint 2)

- **Prometheus scrape:** Config in `monitoring/prometheus.yml`. Scrape targets: Next.js `GET /api/kre/metrics/scrape` (set `ENABLE_PROMETHEUS_SCRAPE=true`) and RAG gateway `GET /metrics`.
- **Grafana dashboard:** Import `monitoring/grafana/dashboards/kre-general.json` for KRE General Domain (hallucination rate, verification coverage, search latency, errors).
- **Alert rules:** `monitoring/alerts/kre-general.yml` (hallucination >20%, coverage <85%, search errors). Load via Prometheus `rule_files`.
- **Full runbook:** See **`docs/deployment/monitoring-runbook.md`** for setup, troubleshooting, and references.

### Key Metrics

- **Latency**: P50, P95, P99 response times
- **Throughput**: Queries per second
- **Error Rate**: 4xx/5xx error percentage
- **Cache Hit Rate**: Semantic cache hit rate
- **Hallucination Rate**: Average hallucination rate
- **NLI Verification Score**: Average NLI verification score

### Grafana Dashboards

1. **KRE Performance Dashboard**
   - Response time percentiles
   - Query throughput
   - Error rates by endpoint

2. **KRE Quality Dashboard**
   - Hallucination rate over time
   - Citation coverage
   - NLI verification scores

3. **KRE Cache Dashboard**
   - Cache hit/miss rates
   - Cache size and eviction rates
   - Semantic cache similarity distribution

### Alerts

- **High Latency**: P95 > 5s for > 5 minutes
- **High Error Rate**: Error rate > 5% for > 5 minutes
- **High Hallucination Rate**: Hallucination rate > 20% for > 10 minutes
- **Cache Miss Spike**: Cache hit rate < 50% for > 10 minutes
- **Service Down**: Health check fails for > 1 minute

## Troubleshooting

### High Latency

1. Check Redis cache hit rate
2. Check Elasticsearch/Weaviate response times
3. Check LLM API response times
4. Review slow query logs
5. Check for rate limiting

### High Error Rate

1. Check service health endpoints
2. Review error logs in Sentry
3. Check API key validity
4. Check database connections
5. Review rate limiting configuration

### High Hallucination Rate

1. Check NLI verification scores
2. Review citation coverage metrics
3. Check context quality scores
4. Review retrieval results
5. Check prompt templates

### Cache Issues

1. Check Redis connectivity
2. Review cache hit/miss rates
3. Check cache TTL configuration
4. Review semantic cache similarity threshold
5. Check cache size limits

### Audio processing (Sprint 3)

1. **Upload returns 503** – Ensure `UPLOAD_SERVICE_URL` points to the Python upload service in the Next.js app.
2. **Status 404 after upload** – Ensure Redis is shared (same `REDIS_URL` and `UPLOAD_STATUS_KEY_PREFIX`) between Python consumer and Next.js; confirm the audio consumer has run and set status.
3. **No speaker labels** – Diarization is optional: set `HUGGINGFACE_TOKEN` and install `pyannote.audio`; accept model conditions on Hugging Face. Disable with `UPLOAD_AUDIO_DIARIZATION_ENABLED=0`.
4. **No summary** – Ensure `OPENAI_API_KEY` is set and `UPLOAD_AUDIO_SUMMARY_ENABLED` is not `0`. Check `AUDIO_SUMMARY_MODEL` if using a custom model.
5. **Full guide** – See **`docs/guides/audio-processing-guide.md`** for pipeline, env vars, and frontend flow.

## Scaling

### Horizontal Scaling

1. Add more application instances behind load balancer
2. Ensure Redis is configured as cluster
3. Ensure MongoDB is configured as replica set
4. Ensure Elasticsearch is configured as cluster
5. Ensure Weaviate is configured as cluster

### Vertical Scaling

1. Increase application memory (for caching)
2. Increase Redis memory
3. Increase Elasticsearch heap size
4. Increase Weaviate resources

## Backup and Recovery

### Data Backup

- **MongoDB**: Daily backups of conversation data
- **Redis**: Snapshot backups (optional, cache can be rebuilt)
- **Elasticsearch**: Index snapshots
- **Weaviate**: Vector index backups

### Recovery Procedures

1. Restore MongoDB from latest backup
2. Rebuild Elasticsearch indices from source data
3. Rebuild Weaviate indices from source data
4. Clear Redis cache (will rebuild on next queries)

## Security

### API Security

- Rate limiting enabled
- Authentication required for all endpoints
- Domain isolation enforced (General domain only)
- Input validation and sanitization

### Data Security

- Encrypt data at rest (MongoDB, Elasticsearch)
- Encrypt data in transit (TLS)
- Secure API keys (use secrets management)
- Regular security audits

## Performance Tuning

### Cache Configuration

- Increase cache TTL for stable queries
- Adjust semantic cache similarity threshold
- Increase cache size limits

### Retrieval Configuration

- Adjust retrieval limits per source
- Tune hybrid search weights (BM25 vs vector)
- Optimize chunking strategy

### Generation Configuration

- Adjust max tokens based on use case
- Tune temperature for different focus modes
- Optimize prompt templates

## Rollback Procedures

1. Stop new deployments
2. Revert to previous Docker image
3. Restore previous configuration
4. Clear caches if needed
5. Monitor for stability

## Maintenance Windows

### Weekly

- Review error logs
- Check cache hit rates
- Review performance metrics
- Update dependencies (if needed)

### Monthly

- Review and optimize slow queries
- Analyze hallucination trends
- Review and update prompts
- Security audit

### Quarterly

- Full system health check
- Performance benchmarking
- Capacity planning review
- Documentation updates

## Support Contacts

- **On-Call Engineer**: [Contact Info]
- **DevOps Team**: [Contact Info]
- **Engineering Lead**: [Contact Info]

## Appendix

### Useful Commands

```bash
# Check service status
docker-compose -f docker-compose.prod.yml ps

# View logs
docker-compose -f docker-compose.prod.yml logs -f kre

# Restart service
docker-compose -f docker-compose.prod.yml restart kre

# Scale service
docker-compose -f docker-compose.prod.yml up -d --scale kre=3
```

### Health Check Endpoints

- `/api/kre/health` - Overall health
- `/api/kre/metrics` - Prometheus metrics
- `/api/kre/analytics/hallucination` - Hallucination analytics
