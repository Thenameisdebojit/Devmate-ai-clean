# KRE Production Readiness Checklist

## Pre-Deployment Verification

### Functional Requirements

- [ ] All integration tests passing (`npm run test:kre`)
- [ ] Search latency P95 < 3 seconds (verified with load testing)
- [ ] Hybrid search improves recall@10 by 15%+ vs. vector-only
- [ ] Crawler processes 1000+ URLs/day without errors
- [ ] Domain isolation verified (no cross-domain data leakage)

### Performance Metrics

- [ ] Search latency P50 < 1.5 seconds
- [ ] Search latency P95 < 3 seconds
- [ ] Search latency P99 < 5 seconds
- [ ] Throughput > 100 queries/second
- [ ] Cache hit rate > 50% for common queries
- [ ] Memory usage stable (no leaks over 24h)

### Infrastructure

- [ ] Elasticsearch cluster healthy and scaled
- [ ] Weaviate cluster healthy and scaled
- [ ] Redis cluster healthy with persistence
- [ ] MongoDB connection pooling configured
- [ ] All services have health checks
- [ ] Monitoring and alerting configured

### Security

- [ ] API keys stored in secure environment variables
- [ ] Rate limiting enabled and tested
- [ ] Authentication required for all endpoints
- [ ] Admin endpoints require admin role
- [ ] Input validation on all user inputs
- [ ] SQL injection prevention (parameterized queries)
- [ ] XSS prevention (input sanitization)
- [ ] CORS configured correctly

### Error Handling

- [ ] Graceful degradation when services unavailable
- [ ] Comprehensive error logging
- [ ] Error messages don't expose sensitive information
- [ ] Retry logic with exponential backoff
- [ ] Circuit breakers for external services

### Domain Isolation

- [ ] Integration tests verify domain isolation
- [ ] All API routes check `domain === 'general'`
- [ ] All database queries filter `domain: 'general'`
- [ ] All indices/collections are domain-specific
- [ ] No shared state between KRE and legacy RAG

### Documentation

- [ ] API documentation complete (OpenAPI spec)
- [ ] Architecture documentation up to date
- [ ] ADRs documented
- [ ] Deployment runbook created
- [ ] Troubleshooting guide available

### Monitoring

- [ ] Prometheus metrics exposed
- [ ] Grafana dashboards configured
- [ ] Alerting rules defined
- [ ] Log aggregation configured
- [ ] Error tracking (Sentry or similar)

## Production Deployment Steps

1. **Pre-deployment**
   - [ ] Run full test suite
   - [ ] Review recent changes
   - [ ] Check dependency updates
   - [ ] Verify environment variables

2. **Deployment**
   - [ ] Deploy to staging first
   - [ ] Run smoke tests
   - [ ] Monitor for 1 hour
   - [ ] Deploy to production
   - [ ] Verify health endpoints

3. **Post-deployment**
   - [ ] Monitor error rates
   - [ ] Check performance metrics
   - [ ] Verify domain isolation
   - [ ] Test search functionality

## Rollback Plan

If issues are detected:

1. Revert to previous deployment
2. Check logs for errors
3. Verify database integrity
4. Test critical paths
5. Document issues for post-mortem

## Success Criteria

- ✅ Zero P0/P1 bugs in production
- ✅ Search latency within SLA (P95 < 3s)
- ✅ Zero cross-domain data leakage
- ✅ 99.9% uptime
- ✅ User satisfaction > 85%
