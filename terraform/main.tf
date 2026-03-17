# Terraform – General Domain RAG (Phase 1 skeleton)
# No resources yet. Add modules (networking, eks, rds, redis) in Phase 2.
# Scope: general domain infrastructure only.

terraform {
  required_version = ">= 1.5"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
  # Uncomment when using remote state (e.g. S3 backend)
  # backend "s3" {
  #   bucket         = "devmate-terraform-state"
  #   key            = "general-domain/terraform.tfstate"
  #   region         = "us-east-1"
  #   encrypt        = true
  #   dynamodb_table = "terraform-lock"
  # }
}

provider "aws" {
  region = var.aws_region
  default_tags {
    tags = {
      Project     = "devmate-general-rag"
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

# Placeholder: no resources. Phase 2 will add:
# - module "networking" { source = "./modules/networking" }
# - module "eks"       { source = "./modules/eks" }
# - module "rds"       { source = "./modules/rds" }
# - module "redis"    { source = "./modules/redis" }
