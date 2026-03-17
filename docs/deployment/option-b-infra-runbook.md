# Option B – Infra & Ops Runbook

**Scope:** K8s/EKS manifests, ES/Weaviate production config, CI deploy. End-to-end production-grade.

---

## 1. Kubernetes / EKS

### 1.1 Layout

| Path | Purpose |
|------|--------|
| `k8s/base/namespace.yaml` | Namespace `devmate-general` |
| `k8s/base/configmap.yaml` | Non-sensitive app env (NODE_ENV, KRE_*, etc.) |
| `k8s/base/secret.yaml.example` | Template for MONGODB_URI, REDIS_URL, ES, WEAVIATE, API keys |
| `k8s/base/deployment-app.yaml` | Next.js app Deployment (replicas, probes, resources) |
| `k8s/base/service-app.yaml` | ClusterIP Service (port 80 → 5000) |
| `k8s/base/ingress.yaml` | Ingress (host, TLS optional) |
| `k8s/base/hpa.yaml` | HorizontalPodAutoscaler (CPU/memory) |
| `k8s/base/kustomization.yaml` | Kustomize base; image overridden in CI |

### 1.2 Apply locally (e.g. minikube / kind)

```bash
# Create namespace and resources (no secret)
kubectl apply -k k8s/base

# Create secret from env (example)
kubectl create secret generic devmate-app-secret -n devmate-general \
  --from-literal=MONGODB_URI='mongodb://user:pass@host:27017/db' \
  --from-literal=REDIS_URL='redis://redis:6379' \
  --from-literal=ELASTICSEARCH_URL='http://elasticsearch:9200' \
  --from-literal=WEAVIATE_URL='http://weaviate:8080' \
  --from-literal=OPENAI_API_KEY='sk-...' \
  --dry-run=client -o yaml | kubectl apply -f -

# Override image
cd k8s/base && kustomize edit set image ghcr.io/your-org/devmate-ai:latest=ghcr.io/your-org/devmate-ai:v1.0.0
kubectl apply -k .
```

### 1.3 EKS

- Create cluster and node group (AWS Console, eksctl, or Terraform).
- Install metrics-server if using HPA.
- Install Ingress controller (e.g. AWS ALB Ingress Controller or nginx-ingress).
- Store kubeconfig in CI secret as base64: `cat ~/.kube/config | base64 -w0`.
- Add repo secret `KUBE_CONFIG` with that value so the deploy workflow can run `kubectl apply -k k8s/base`.

### 1.4 Image

- Replace `ghcr.io/your-org/devmate-ai` in `deployment-app.yaml` and `kustomization.yaml` with your registry/repo.
- CI uses the image digest from the build job so the deployed image is the one just built.

---

## 2. Elasticsearch & Weaviate

### 2.1 Elasticsearch

- **Single-node (current):** `config/elasticsearch/production.yml` documents cluster name, discovery, heap. Use with `ES_JAVA_OPTS=-Xms2g -Xmx2g` and `discovery.type=single-node` in docker-compose or K8s env.
- **Multi-node / EKS:** Use discovery.seed_hosts and cluster.initial_master_nodes; enable xpack.security and TLS for production.
- **Managed:** Use Amazon OpenSearch or Elastic Cloud; set `ELASTICSEARCH_URL` in app Secret to the service URL.

### 2.2 Weaviate

- **Env:** `config/weaviate/production.env.example` lists production-oriented env vars (persistence, auth, vectorizer, cluster).
- **docker-compose.prod.yml** already uses compatible settings; for K8s run Weaviate (and optional t2v-transformers) as separate Deployments/StatefulSets or use a Helm chart.

---

## 3. CI

### 3.1 Workflows

| Workflow | Trigger | Jobs |
|----------|--------|------|
| **backend-ci.yml** | PR/push under `backend/` | Lint (Black, isort, Ruff), Pytest |
| **kre-ci.yml** | PR/push under `lib/kre/`, `app/api/kre/`, `tests/kre/` | Lint, TypeScript, KRE tests, security, Next.js build |
| **deploy.yml** | Tags `v*`, workflow_dispatch | Build and push image; deploy to K8s (if `KUBE_CONFIG` set) or document fallback |
| **k8s-validate.yml** | PR/push under `k8s/` | `kubectl apply -k k8s/base --dry-run=client` (and server if cluster available) |

### 3.2 Deploy (Option B)

- **Build and push:** On tag push or workflow_dispatch, build the Docker image and push to GHCR with tags (e.g. digest, semver, latest).
- **Deploy to K8s:** If secret `KUBE_CONFIG` is set (base64 kubeconfig), the deploy job configures kubectl, runs `kustomize edit set image` with the built image digest, then `kubectl apply -k k8s/base` and `kubectl rollout status`.
- **No K8s:** If `KUBE_CONFIG` is not set, the job only prints instructions; you can deploy with docker-compose (e.g. `docker-compose -f docker-compose.prod.yml up -d`) or your own pipeline.

### 3.3 Secrets

- **KUBE_CONFIG:** Base64-encoded kubeconfig for the target cluster (staging/production).
- **GITHUB_TOKEN:** Provided by Actions for GHCR push.
- App secrets (MONGODB_URI, REDIS_URL, API keys) are not in CI; create them in the cluster (or inject via your CD tool).

---

## 4. Production checklist

- [ ] Namespace and RBAC (if multi-tenant).
- [ ] Secret `devmate-app-secret` created in `devmate-general` with real URIs and keys.
- [ ] Image name in `k8s/base` updated to your registry/repo.
- [ ] Ingress host and TLS (cert-manager or static secret).
- [ ] ES/Weaviate either in-cluster with production config or as managed services; app env points to correct URLs.
- [ ] HPA and resource limits tuned for your load.
- [ ] Health endpoint `/api/kre/health` used by probes and ingress health checks.

---

## 5. Option C

After Option B is complete, proceed to **Option C** (LLM extras, e.g. speculative decoding hooks).
