# General Domain RAG – Terraform outputs (Phase 1 skeleton)
# Populate when modules are added (e.g. EKS cluster endpoint, RDS host, Redis endpoint).

output "environment" {
  description = "Current environment"
  value       = var.environment
}

output "aws_region" {
  description = "AWS region"
  value       = var.aws_region
}

# Phase 2 examples:
# output "eks_cluster_endpoint" { value = module.eks.endpoint }
# output "rds_host"            { value = module.rds.endpoint }
# output "redis_endpoint"       { value = module.redis.endpoint }
