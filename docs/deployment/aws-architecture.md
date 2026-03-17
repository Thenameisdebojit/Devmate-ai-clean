# AWS Architecture – General Domain RAG Search Engine

**Phase 1 – Foundation & Architecture**  
**Scope:** General domain only. Other domains (web-dev, ml-ai, etc.) are unchanged.

---

## 1. Multi-Account Strategy

| Account | Purpose | Access |
|--------|----------|--------|
| **Root** | Billing, security, SCPs | Minimal; no daily use |
| **Development** | Engineering experimentation, feature branches | All devs; limited IAM |
| **Staging** | Pre-production, integration tests | CI/CD + release leads |
| **Production** | Live traffic | Restricted; change control |

---

## 2. IAM Roles (Development Account)

| Role | Permissions | Used By |
|------|-------------|---------|
| **Developer** | EC2, EKS (dev), S3 (dev), RDS (dev). No delete on prod-like resources. | Engineers |
| **CI/CD** | ECR push, EKS deploy (dev/staging), RDS parameter store read | GitHub Actions |
| **Database Admin** | RDS (all envs), Secrets Manager / Parameter Store | DB engineer / automation |
| **On-call Admin** | Broader read + restart/redeploy; time-limited | On-call rotation |

---

## 3. Networking (per environment)

- **VPC** per environment (dev, staging, prod).
- **3 AZs** for high availability.
- **Public subnets:** NAT gateways for outbound from private subnets.
- **Private subnets:** EKS node groups, RDS (no public IP).
- **Security groups:**
  - ALB: 80, 443 from internet (or WAF).
  - EKS workers: internal only (ALB, same-VPC).
  - RDS: 5432 from EKS security group only.
  - Bastion (optional): SSH from approved IPs for debugging.
- **VPC endpoints (optional):** S3, ECR, CloudWatch Logs to reduce NAT and improve security.

---

## 4. Core Services (General Domain)

| Component | AWS Service | Notes |
|-----------|------------|--------|
| Compute | EKS (Kubernetes) | CPU node group (e.g. Graviton); GPU node group (e.g. P4d) for inference later |
| OLTP DB | RDS PostgreSQL 16 | Multi-AZ; encrypted; dev/staging/prod |
| Cache | ElastiCache Redis 7.2 | Cluster mode for HA |
| Vector DB | Self-hosted Weaviate on EKS or managed later | Phase 1: local/docker; Phase 2+: EKS or vendor |
| Search index | Elasticsearch (OpenSearch) or self-hosted on EKS | BM25 index for general domain |
| Object storage | S3 | PDFs, images, backups; lifecycle + encryption |
| Container registry | ECR | One repo per service or monorepo image |

---

## 5. EKS Cluster (Conceptual)

- **Version:** 1.29+.
- **Node groups:**
  - **CPU workers:** e.g. c7g.4xlarge (Graviton3); autoscale 3–20.
  - **GPU workers (Phase 2+):** e.g. p4d.24xlarge; taints for inference only; autoscale 1–8.
- **Private endpoint:** enabled for control plane.
- **Public endpoint:** optional; prefer VPN/bastion for admin.

---

## 6. CI/CD Flow

1. **GitHub Actions** on PR / push to main.
2. **Build** Docker images (Next.js app; future backend services).
3. **Push** to ECR (dev/staging/prod by branch or tag).
4. **Deploy** to EKS via kubectl/Helm/ArgoCD (dev auto-deploy; staging/prod manual or approval).
5. **Health check** after deploy; rollback on failure.

---

## 7. Security and Compliance

- **Secrets:** Parameter Store or Secrets Manager; no secrets in code or env in repo.
- **Encryption:** RDS, S3, EBS at rest; TLS in transit.
- **Network:** Private subnets for data and compute; minimal public exposure.

---

## 8. Documentation References

- **ADR-001:** Docker Compose for local dev (no AWS required for day-to-day dev).
- **ADR-004:** Domain isolation (general vs other domains); same isolation applies in AWS (separate VPCs/accounts or namespaces).

---

*This document is part of Phase 1 (Foundation). Infrastructure-as-code (Terraform) and detailed runbooks are added in later Phase 1 sprints.*
