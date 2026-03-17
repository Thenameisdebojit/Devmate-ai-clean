# Infrastructure Deployment Runbook – General Domain RAG

**Scope:** AWS (or equivalent) infrastructure for the general domain RAG backend and data stores. Other domains and existing hosting are out of scope.

---

## Overview

Phase 1 provides a **Terraform skeleton** under `terraform/`. No resources are created yet; this runbook describes how to use Terraform once modules are added (Phase 2) and how to validate and tear down.

Reference architecture: [AWS Architecture](aws-architecture.md).

---

## Prerequisites

- **Terraform** >= 1.5 installed
- **AWS CLI** configured with credentials that can create VPC, EKS, RDS, ElastiCache, S3, IAM
- **kubectl** (when EKS is added) for cluster access
- Separate **AWS accounts or workspaces** for dev / staging / prod (recommended)

---

## Terraform layout (Phase 1)

```
terraform/
├── main.tf              # Provider + placeholder (no resources yet)
├── variables.tf         # aws_region, environment, project_name
├── outputs.tf           # Placeholder outputs
├── environments/
│   ├── dev.tfvars
│   ├── staging.tfvars
│   └── prod.tfvars
└── modules/             # Empty; add networking, eks, rds, redis in Phase 2
```

---

## Deployment procedure (when modules exist)

### 1. Initialize

```bash
cd terraform
terraform init
```

### 2. Plan

```bash
terraform plan -var-file=environments/dev.tfvars -out=tfplan
```

Review the plan. Ensure only general-domain resources are created and names/tags include the project prefix.

### 3. Apply

```bash
terraform apply tfplan
```

Or without saving plan: `terraform apply -var-file=environments/dev.tfvars` (and confirm at prompt).

### 4. Verify

- **VPC / subnets:** In AWS Console or `aws ec2 describe-vpcs`, confirm CIDR and tags.
- **EKS:** `aws eks update-kubeconfig --region <region> --name <cluster-name>` then `kubectl get nodes`.
- **RDS:** Check endpoint in Terraform output; test connection from a bastion or EKS pod (security groups permitting).
- **Redis:** Check endpoint; test from app or `redis-cli`.
- **S3:** Bucket exists and access from app works with the configured IAM.

### 5. Post-deploy

- Store **Terraform state** in S3 + DynamoDB lock (uncomment backend in `main.tf` and run `terraform init -reconfigure`).
- **Secrets:** Use Parameter Store or Secrets Manager; do not put secrets in tfvars or state.
- **CI/CD:** Run Terraform from a pipeline (e.g. GitHub Actions) with restricted credentials and apply only after review.

---

## Rollback / teardown

- **Rollback:** Revert Terraform code and run `terraform plan` then `terraform apply` to remove or change resources. For app rollbacks, use Kubernetes or your deploy process, not Terraform.
- **Destroy (dev/staging):**

  ```bash
  terraform destroy -var-file=environments/dev.tfvars
  ```

  Confirm carefully. Ensure no critical data is only in the resources being destroyed (e.g. RDS snapshots if needed).

---

## Phase 2 additions (checklist)

When implementing real infrastructure:

- [ ] **modules/networking** – VPC, public/private subnets (3 AZs), NAT, security groups (ALB, EKS, RDS, Redis).
- [ ] **modules/eks** – Cluster, CPU and (optionally) GPU node groups, OIDC for IRSA.
- [ ] **modules/rds** – PostgreSQL 16, multi-AZ for prod, parameter group, no public access.
- [ ] **modules/redis** – ElastiCache Redis 7.2, cluster mode for HA.
- [ ] **S3** – Buckets for general domain (e.g. documents, uploads); lifecycle and encryption.
- [ ] **Outputs** – EKS endpoint, RDS host, Redis endpoint, S3 bucket names; document in this runbook.
- [ ] **Backend** – S3 + DynamoDB for state; restrict access with IAM and encryption.

---

## Security and compliance

- Use **least-privilege IAM** for Terraform and for resources it creates.
- **Encrypt** RDS, S3, and ElastiCache at rest; use TLS in transit.
- **No secrets** in tfvars or in state; use variables that reference Parameter Store/Secrets Manager or CI secrets.
- **Tags** – Keep `Project`, `Environment`, `ManagedBy` for cost and governance.

---

## Contacts and references

- **Architecture:** [Phase 1 Final Architecture](../architecture/phase1-final-architecture-specification.md), [AWS Architecture](aws-architecture.md)
- **ADR:** ADR-010 (PostgreSQL), ADR-011 (Redis), ADR-012 (S3)
- **CI/CD:** [CI/CD Runbook](ci-cd-runbook.md) (Terraform can be run from a workflow with approval for apply/destroy)
