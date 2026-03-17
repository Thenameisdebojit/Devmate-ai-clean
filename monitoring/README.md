# Monitoring Stack (Sprint 2 – General Domain)

Reproducible Prometheus scrape config, Grafana dashboard, and alert rules for KRE and RAG gateway.

## Contents

- **`prometheus.yml`** – Scrape config for Next.js KRE (`/api/kre/metrics/scrape`) and RAG gateway (`/metrics`). Adjust `targets` for your environment.
- **`grafana/dashboards/kre-general.json`** – Dashboard: RAG hallucination rate, verification coverage, KRE search latency and errors. Import in Grafana (Dashboards → Import → Upload JSON).
- **`alerts/kre-general.yml`** – Alert rules: hallucination rate >20%, verification coverage <85%, KRE search errors. Add to Prometheus `rule_files` if using Prometheus alerting.

## Quick start

1. **Enable scrape endpoint (Next.js)**  
   Set `ENABLE_PROMETHEUS_SCRAPE=true` on the Next.js app so `/api/kre/metrics/scrape` returns metrics (no auth). Use only in a trusted network.

2. **Run Prometheus**  
   From repo root:
   ```bash
   prometheus --config.file=monitoring/prometheus.yml --web.enable-lifecycle
   ```
   Default UI: http://localhost:9090

3. **Run Grafana**  
   Add a Prometheus data source pointing to your Prometheus URL, then import `monitoring/grafana/dashboards/kre-general.json` (set the datasource variable if prompted).

4. **Optional: load alert rules**  
   In `prometheus.yml`, under `global:`, add:
   ```yaml
   rule_files:
     - "monitoring/alerts/kre-general.yml"
   ```
   Restart Prometheus. Configure Alertmanager if you want notifications.

## Endpoints

| Service        | Endpoint                      | Auth        |
|----------------|-------------------------------|------------|
| Next.js (KRE) | `GET /api/kre/metrics`        | Admin only |
| Next.js (KRE) | `GET /api/kre/metrics/scrape` | None (if `ENABLE_PROMETHEUS_SCRAPE=true`) |
| RAG gateway   | `GET /metrics`                | None       |
| RAG gateway   | `GET /api/v1/metrics`         | Optional bearer |

## Metrics exposed

- **KRE (Next.js):** `kre_search_latency_seconds`, `kre_search_errors_total`, `kre_cache_hits_total`, `kre_cache_misses_total`, `kre_llm_latency_seconds`, plus default Node.js metrics.
- **RAG gateway:** `rag_hallucination_rate_rolling`, `rag_verification_coverage`, `rag_claim_count_total`, `rag_metrics_sample_size`.

See runbook: `docs/deployment/monitoring-runbook.md` (Sprint 2).
