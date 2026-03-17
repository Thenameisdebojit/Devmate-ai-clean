# Option B – Infra & Ops Completion Summary

**Goal:** Deliver Option B end-to-end (K8s/EKS manifests, ES/Weaviate configs, CI) so that after completion we can move to Option C.

---

## Delivered

### 1. K8s / EKS manifests

| Item | Location | Notes |
|------|----------|--------|
| Namespace | `k8s/base/namespace.yaml` | `devmate-general` |
| ConfigMap | `k8s/base/configmap.yaml` | NODE_ENV, PORT, KRE_* |
| Secret template | `k8s/base/secret.yaml.example` | MONGODB_URI, REDIS_URL, ES, WEAVIATE, API keys; create real secret separately |
| Deployment | `k8s/base/deployment-app.yaml` | Next.js app, replicas=2, liveness/readiness on `/api/kre/health`, resources |
| Service | `k8s/base/service-app.yaml` | ClusterIP 80 → 5000 |
| Ingress | `k8s/base/ingress.yaml` | Host, annotations for nginx/ALB, TLS optional |
| HPA | `k8s/base/hpa.yaml` | CPU 70%, memory 80%, min 2 max 10 |
| Kustomize | `k8s/base/kustomization.yaml` | `kubectl apply -k k8s/base`; image override for CI |

### 2. ES / Weaviate configs

| Item | Location | Notes |
|------|----------|--------|
| Elasticsearch | `config/elasticsearch/production.yml` | Single-node and production notes; use with ES_JAVA_OPTS and discovery in compose/K8s |
| Weaviate | `config/weaviate/production.env.example` | Persistence, auth, vectorizer, cluster; align with docker-compose.prod |

### 3. CI

| Item | Change | Notes |
|------|--------|--------|
| deploy.yml | Staging job renamed to `deploy-k8s-staging`; steps to configure kubeconfig from `KUBE_CONFIG`, run `kustomize edit set image` with built image digest, `kubectl apply -k k8s/base`, rollout status | Runs when `KUBE_CONFIG` secret is set; otherwise prints runbook link |
| k8s-validate.yml | New workflow | On PR/push under `k8s/`, runs `kubectl apply -k k8s/base --dry-run=client` |

### 4. Docs

| Item | Location |
|------|----------|
| Runbook | `docs/deployment/option-b-infra-runbook.md` – apply steps, EKS, ES/Weaviate, CI, secrets, production checklist |

---

## Usage

- **Local / dev:** `kubectl apply -k k8s/base` (create secret from example first).
- **EKS:** Create cluster, add `KUBE_CONFIG` (base64 kubeconfig) to repo secrets; on tag or workflow_dispatch (staging), deploy job applies manifests with the built image.
- **Validate:** Pushes/PRs that touch `k8s/` run k8s-validate.yml (dry-run).

---

## Next: Option C

After Option B, proceed to **Option C** (LLM extras, e.g. speculative decoding hooks).
