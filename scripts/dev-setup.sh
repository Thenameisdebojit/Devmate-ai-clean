#!/bin/bash

# Development Environment Setup Script for KRE General Domain
# This script sets up the local development environment with Docker Compose services

set -e  # Exit on error

echo "🚀 Setting up KRE General Domain Development Environment"
echo "=================================================="

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Error: Docker is not running. Please start Docker Desktop and try again."
    exit 1
fi

# Check if Docker Compose is available
if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
    echo "❌ Error: Docker Compose is not installed. Please install Docker Compose and try again."
    exit 1
fi

# Use docker compose (v2) if available, otherwise docker-compose (v1)
if docker compose version &> /dev/null; then
    COMPOSE_CMD="docker compose"
else
    COMPOSE_CMD="docker-compose"
fi

echo ""
echo "📦 Starting Docker Compose services..."
cd "$(dirname "$0")/.."
$COMPOSE_CMD -f docker-compose.dev.yml up -d

echo ""
echo "⏳ Waiting for services to be healthy..."
sleep 5

# Wait for services to be ready
echo "Checking service health..."

# Check PostgreSQL
echo -n "  PostgreSQL: "
for i in {1..30}; do
    if docker exec kre-general-postgres pg_isready -U kre_dev > /dev/null 2>&1; then
        echo "✅ Ready"
        break
    fi
    if [ $i -eq 30 ]; then
        echo "❌ Timeout"
        exit 1
    fi
    sleep 1
done

# Check Redis
echo -n "  Redis: "
for i in {1..30}; do
    if docker exec kre-general-redis redis-cli ping > /dev/null 2>&1; then
        echo "✅ Ready"
        break
    fi
    if [ $i -eq 30 ]; then
        echo "❌ Timeout"
        exit 1
    fi
    sleep 1
done

# Check MongoDB
echo -n "  MongoDB: "
for i in {1..30}; do
    if docker exec kre-general-mongodb mongosh --quiet --eval "db.adminCommand('ping')" > /dev/null 2>&1; then
        echo "✅ Ready"
        break
    fi
    if [ $i -eq 30 ]; then
        echo "❌ Timeout"
        exit 1
    fi
    sleep 1
done

# Check Elasticsearch
echo -n "  Elasticsearch: "
for i in {1..60}; do
    if curl -s http://localhost:9201/_cluster/health > /dev/null 2>&1; then
        echo "✅ Ready"
        break
    fi
    if [ $i -eq 60 ]; then
        echo "❌ Timeout"
        exit 1
    fi
    sleep 2
done

# Check Weaviate
echo -n "  Weaviate: "
for i in {1..60}; do
    if curl -s http://localhost:8081/v1/.well-known/ready > /dev/null 2>&1; then
        echo "✅ Ready"
        break
    fi
    if [ $i -eq 60 ]; then
        echo "❌ Timeout"
        exit 1
    fi
    sleep 2
done

# Check MinIO (S3-compatible - Phase 1 General Domain RAG)
echo -n "  MinIO: "
for i in {1..30}; do
    if curl -s http://localhost:9001/minio/health/live > /dev/null 2>&1; then
        echo "✅ Ready"
        break
    fi
    if [ $i -eq 30 ]; then
        echo "❌ Timeout"
        exit 1
    fi
    sleep 1
done

echo ""
echo "✅ All services are healthy!"
echo ""

# Optional: Run general-domain PostgreSQL migrations (Phase 1)
MIGRATION_FILE="$(dirname "$0")/../backend/migrations/sql/001_initial_schema.sql"
if [ -f "$MIGRATION_FILE" ]; then
  if command -v psql &> /dev/null; then
    echo "📂 Running general-domain DB migrations..."
    if PGPASSWORD=kre_dev_password psql -h localhost -p 5433 -U kre_dev -d kre_general_dev -f "$MIGRATION_FILE" 2>/dev/null; then
      echo "✅ Migrations applied"
    else
      echo "⚠️  Migrations skipped (psql failed or already applied)"
    fi
  else
    echo "💡 Tip: Install psql to auto-apply migrations, or run: psql -h localhost -p 5433 -U kre_dev -d kre_general_dev -f backend/migrations/sql/001_initial_schema.sql"
  fi
  echo ""
fi

# Validate environment variables
echo "🔍 Validating environment variables..."
if [ ! -f .env.local ]; then
    echo "⚠️  Warning: .env.local not found"
    echo "   Please copy .env.example to .env.local and configure your API keys"
else
    # Check for critical KRE variables
    MISSING_VARS=()
    if ! grep -q "KRE_ENABLED" .env.local 2>/dev/null; then
        MISSING_VARS+=("KRE_ENABLED")
    fi
    if ! grep -q "ELASTICSEARCH_URL" .env.local 2>/dev/null; then
        MISSING_VARS+=("ELASTICSEARCH_URL")
    fi
    
    if [ ${#MISSING_VARS[@]} -gt 0 ]; then
        echo "⚠️  Warning: Missing KRE environment variables: ${MISSING_VARS[*]}"
        echo "   Please check .env.local and ensure all KRE variables are set"
    else
        echo "✅ Environment variables validated"
    fi
fi

echo ""
echo "📋 Service URLs:"
echo "  PostgreSQL:   localhost:5433 (user: kre_dev, password: kre_dev_password, db: kre_general_dev)"
echo "  Redis:        localhost:6380"
echo "  MongoDB:      localhost:27018 (user: kre_dev, password: kre_dev_password)"
echo "  Elasticsearch: http://localhost:9201"
echo "  Weaviate:     http://localhost:8081"
echo "  MinIO (S3):   http://localhost:9001 (Console: http://localhost:9002, user: kre_dev, password: kre_dev_password)"
echo ""
echo "💡 Next steps:"
echo "  1. Update your .env.local with the connection strings above"
echo "  2. Run 'npm install' if you haven't already"
echo "  3. Run 'npm run dev' to start the Next.js development server"
echo "  4. Use 'npm run dev:stop' to stop all services"
echo ""
