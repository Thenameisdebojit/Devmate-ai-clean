# Terraform – General Domain RAG Infrastructure

**Phase 1 skeleton.** Use for staging/production AWS (or other cloud) when ready. Scope: general domain only.

## Structure

```
terraform/
├── main.tf           # Root module (minimal placeholder)
├── variables.tf      # Input variables
├── outputs.tf        # Outputs (e.g. EKS endpoint, RDS host)
├── modules/          # Reusable modules (to be added)
│   ├── networking/   # VPC, subnets, security groups
│   ├── eks/          # EKS cluster, node groups
│   ├── rds/          # PostgreSQL
│   └── redis/        # ElastiCache Redis
└── environments/
    ├── dev.tfvars
    ├── staging.tfvars
    └── prod.tfvars
```

## Prerequisites

- **Terraform** >= 1.5
- **AWS CLI** configured (or other provider)
- **Credentials** with permissions for VPC, EKS, RDS, etc. (see [AWS Architecture](../docs/deployment/aws-architecture.md))

## Usage (when implemented)

```bash
cd terraform
terraform init
terraform plan -var-file=environments/dev.tfvars
terraform apply -var-file=environments/dev.tfvars
```

## Current state

- **main.tf** is a placeholder (no resources). Real modules and resources will be added in Phase 2 when we deploy the backend to AWS.
- See [Infrastructure Deployment Runbook](../docs/deployment/infrastructure-deployment-runbook.md) for the full procedure and validation steps.
