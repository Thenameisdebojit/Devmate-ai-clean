# Monitoring Runbook (Sprint 2 – General Domain)

How to run and use the Prometheus + Grafana monitoring stack for KRE and RAG gateway.

## Prerequisites

- Next.js app (KRE) and/or RAG gateway running.
- Prometheus binary ([prometheus.io](https://prometheus.io/download/)).
- Grafana ([grafana.com](https://grafana.com/grafana/download/)).

## 1. Expose metrics for scraping

### Next.js (KRE)

- **Admin-only (default):** `GET /api/kre/metrics` returns Prometheus text format; requires authenticated admin/superuser.
- **Scrape (no auth):** Set `ENABLE_PROMETHEUS_SCRAPE=true` in the Next.js environment. Then `GET /api/kre/metrics/scrape` returns the same metrics without auth. **Use only in a trusted/internal network** (e.g. same cluster as Prometheus).

### RAG gateway (Python)

- **Scrape:** `GET /metrics` returns Prometheus text format (no auth). Metrics: `rag_hallucination_rate_rolling`, `rag_verification_coverage`, `rag_claim_count_total`, `rag_metrics_sample_size`.

## 2. Run Prometheus

From the repo root:

```bash
prometheus --config.file=monitoring/prometheus.yml --web.enable-lifecycle
```

- UI: http://localhost:9090  
- Adjust `monitoring/prometheus.yml` so `targets` match your hosts/ports (e.g. `nextjs:5000`, `rag-gateway:8000`).

## 3. Run Grafana and import dashboard

1. Start Grafana and add a **Prometheus** data source (URL = your Prometheus URL, e.g. `http://localhost:9090`).
2. **Dashboards** → **Import** → **Upload JSON file** → choose `monitoring/grafana/dashboards/kre-general.json`.
3. Select the Prometheus data source for the `datasource` variable if prompted.
4. Dashboard **"KRE General Domain"** shows: RAG hallucination rate, verification coverage, KRE search latency, KRE search errors.

## 4. Alerts

- Rules are in `monitoring/alerts/kre-general.yml`.
- To enable: add to `prometheus.yml`:
  ```yaml
  rule_files:
    - "monitoring/alerts/kre-general.yml"
  ```
- Alerts: **RAGHallucinationRateHigh** (>20%), **RAGVerificationCoverageLow** (<85%), **KRESearchErrorsHigh** (spike). Configure Alertmanager if you need routing/notifications.

## 5. Troubleshooting

| Issue | Check |
|-------|--------|
| No data for KRE | Next.js must have `ENABLE_PROMETHEUS_SCRAPE=true` and Prometheus must scrape `/api/kre/metrics/scrape`; target host/port correct in `prometheus.yml`. |
| No data for RAG | RAG gateway must be running; Prometheus must scrape `GET /metrics`; target host/port correct. |
| Dashboard "No data" | In Grafana, ensure the data source is the same Prometheus that scrapes the targets; check Prometheus → Status → Targets. |

## References

- Monitoring assets: `monitoring/README.md`, `monitoring/prometheus.yml`, `monitoring/grafana/dashboards/kre-general.json`, `monitoring/alerts/kre-general.yml`.
- Hallucination monitoring: `docs/guides/hallucination-monitoring-and-improvement.md`.
- Production runbook: `docs/kre/PRODUCTION_RUNBOOK.md` (Monitoring section).
