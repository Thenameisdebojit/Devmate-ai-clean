# KRE General Domain – Load Testing Guide

This guide describes how to run **load tests** against the General-domain KRE
search and streaming endpoints without impacting other domains.

## 1. Prerequisites

- Node.js and npm installed
- `k6` installed locally (`brew install k6` on macOS, or see k6 docs)
- Dev services running (`npm run dev:services`) and app running (`npm run dev`)

## 2. Targets

We focus only on **General-domain KRE** endpoints:

- `POST http://localhost:5000/api/kre/search`
- `GET  http://localhost:5000/api/kre/search/stream?query=...&domain=general`
- `GET  http://localhost:5000/api/kre/health`
- `GET  http://localhost:5000/api/kre/metrics`

Other domains (webdev, research, etc.) are not involved in these tests.

## 3. Baseline Test (kre-baseline.js)

Use `scripts/load/kre-baseline.js` to run a light baseline:

```bash
k6 run scripts/load/kre-baseline.js
```

Suggested parameters inside the script:

- VUs: 10
- Duration: 10m

Monitor:

- P50 / P95 / P99 latency
- Error rate
- Resource usage (CPU, memory)

## 4. Stress Test (kre-stress.js)

Use `scripts/load/kre-stress.js` to progressively increase load:

```bash
k6 run scripts/load/kre-stress.js
```

Suggested pattern:

- Stage 1: 50 VUs for 5m
- Stage 2: 100 VUs for 10m
- Stage 3: 200 VUs for 10m

Monitor:

- When latency starts to spike
- Error codes (e.g. 429 from rate limiting, 5xx from dependencies)
- KRE metrics (`/api/kre/metrics`) during the test

## 5. Safety Notes

- Run load tests only against **staging** or a dedicated test environment.
- Ensure rate limiting is configured to protect production.
- Keep domain set to `general` to preserve isolation.\n
