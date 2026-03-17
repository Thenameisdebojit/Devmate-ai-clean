# Development Environment Setup Script for KRE General Domain (PowerShell)
# This script sets up the local development environment with Docker Compose services

Write-Host "🚀 Setting up KRE General Domain Development Environment" -ForegroundColor Cyan
Write-Host "==================================================" -ForegroundColor Cyan
Write-Host ""

# Check if Docker is running
try {
    docker info | Out-Null
} catch {
    Write-Host "❌ Error: Docker is not running. Please start Docker Desktop and try again." -ForegroundColor Red
    exit 1
}

# Check if Docker Compose is available
$composeCmd = $null
if (docker compose version 2>$null) {
    $composeCmd = "docker compose"
} elseif (Get-Command docker-compose -ErrorAction SilentlyContinue) {
    $composeCmd = "docker-compose"
} else {
    Write-Host "❌ Error: Docker Compose is not installed. Please install Docker Compose and try again." -ForegroundColor Red
    exit 1
}

Write-Host "📦 Starting Docker Compose services..." -ForegroundColor Yellow
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Split-Path -Parent $scriptDir
Set-Location $projectRoot

Invoke-Expression "$composeCmd -f docker-compose.dev.yml up -d"

Write-Host ""
Write-Host "⏳ Waiting for services to be healthy..." -ForegroundColor Yellow
Start-Sleep -Seconds 5

# Wait for services to be ready
Write-Host "Checking service health..." -ForegroundColor Yellow

# Check PostgreSQL
Write-Host -NoNewline "  PostgreSQL: "
$postgresReady = $false
for ($i = 1; $i -le 30; $i++) {
    try {
        docker exec kre-general-postgres pg_isready -U kre_dev 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✅ Ready" -ForegroundColor Green
            $postgresReady = $true
            break
        }
    } catch {}
    Start-Sleep -Seconds 1
}
if (-not $postgresReady) {
    Write-Host "❌ Timeout" -ForegroundColor Red
    exit 1
}

# Check Redis
Write-Host -NoNewline "  Redis: "
$redisReady = $false
for ($i = 1; $i -le 30; $i++) {
    try {
        docker exec kre-general-redis redis-cli ping 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✅ Ready" -ForegroundColor Green
            $redisReady = $true
            break
        }
    } catch {}
    Start-Sleep -Seconds 1
}
if (-not $redisReady) {
    Write-Host "❌ Timeout" -ForegroundColor Red
    exit 1
}

# Check MongoDB
Write-Host -NoNewline "  MongoDB: "
$mongoReady = $false
for ($i = 1; $i -le 30; $i++) {
    try {
        docker exec kre-general-mongodb mongosh --quiet --eval "db.adminCommand('ping')" 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✅ Ready" -ForegroundColor Green
            $mongoReady = $true
            break
        }
    } catch {}
    Start-Sleep -Seconds 1
}
if (-not $mongoReady) {
    Write-Host "❌ Timeout" -ForegroundColor Red
    exit 1
}

# Check Elasticsearch
Write-Host -NoNewline "  Elasticsearch: "
$esReady = $false
for ($i = 1; $i -le 60; $i++) {
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:9201/_cluster/health" -UseBasicParsing -TimeoutSec 2 -ErrorAction SilentlyContinue
        if ($response.StatusCode -eq 200) {
            Write-Host "✅ Ready" -ForegroundColor Green
            $esReady = $true
            break
        }
    } catch {}
    Start-Sleep -Seconds 2
}
if (-not $esReady) {
    Write-Host "❌ Timeout" -ForegroundColor Red
    exit 1
}

# Check Weaviate
Write-Host -NoNewline "  Weaviate: "
$weaviateReady = $false
for ($i = 1; $i -le 60; $i++) {
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:8081/v1/.well-known/ready" -UseBasicParsing -TimeoutSec 2 -ErrorAction SilentlyContinue
        if ($response.StatusCode -eq 200) {
            Write-Host "✅ Ready" -ForegroundColor Green
            $weaviateReady = $true
            break
        }
    } catch {}
    Start-Sleep -Seconds 2
}
if (-not $weaviateReady) {
    Write-Host "❌ Timeout" -ForegroundColor Red
    exit 1
}

# Check MinIO (S3-compatible - Phase 1 General Domain RAG)
Write-Host -NoNewline "  MinIO: "
$minioReady = $false
for ($i = 1; $i -le 30; $i++) {
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:9001/minio/health/live" -UseBasicParsing -TimeoutSec 2 -ErrorAction SilentlyContinue
        if ($response.StatusCode -eq 200) {
            Write-Host "✅ Ready" -ForegroundColor Green
            $minioReady = $true
            break
        }
    } catch {}
    Start-Sleep -Seconds 1
}
if (-not $minioReady) {
    Write-Host "❌ Timeout" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "✅ All services are healthy!" -ForegroundColor Green
Write-Host ""

# Validate environment variables
Write-Host "🔍 Validating environment variables..." -ForegroundColor Yellow
if (-not (Test-Path ".env.local")) {
    Write-Host "⚠️  Warning: .env.local not found" -ForegroundColor Yellow
    Write-Host "   Please copy .env.example to .env.local and configure your API keys"
} else {
    # Check for critical KRE variables
    $envContent = Get-Content ".env.local" -Raw
    $missingVars = @()
    
    if ($envContent -notmatch "KRE_ENABLED") {
        $missingVars += "KRE_ENABLED"
    }
    if ($envContent -notmatch "ELASTICSEARCH_URL") {
        $missingVars += "ELASTICSEARCH_URL"
    }
    if ($envContent -notmatch "WEAVIATE_URL") {
        $missingVars += "WEAVIATE_URL"
    }
    
    if ($missingVars.Count -gt 0) {
        Write-Host "⚠️  Warning: Missing KRE environment variables: $($missingVars -join ', ')" -ForegroundColor Yellow
        Write-Host "   Please check .env.local and ensure all KRE variables are set"
    } else {
        Write-Host "✅ Environment variables validated" -ForegroundColor Green
    }
}

# Seed General domain data (optional)
Write-Host ""
Write-Host "🌱 Seeding General domain test data..." -ForegroundColor Yellow
try {
    $nodePath = Get-Command node -ErrorAction SilentlyContinue
    if ($nodePath) {
        $seedScript = Join-Path $projectRoot "scripts\seed-kre-general.ts"
        if (Test-Path $seedScript) {
            npx tsx $seedScript 2>&1 | Out-Null
            if ($LASTEXITCODE -eq 0) {
                Write-Host "✅ Seed data created" -ForegroundColor Green
            } else {
                Write-Host "⚠️  Seed script failed (non-critical)" -ForegroundColor Yellow
            }
        }
    }
} catch {
    Write-Host "⚠️  Could not run seed script (non-critical)" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "📋 Service URLs:" -ForegroundColor Cyan
Write-Host "  PostgreSQL:   localhost:5433 (user: kre_dev, password: kre_dev_password, db: kre_general_dev)"
Write-Host "  Redis:        localhost:6380"
Write-Host "  MongoDB:      localhost:27018 (user: kre_dev, password: kre_dev_password)"
Write-Host "  Elasticsearch: http://localhost:9201"
Write-Host "  Weaviate:     http://localhost:8081"
Write-Host "  MinIO (S3):   http://localhost:9001 (Console: http://localhost:9002, user: kre_dev, password: kre_dev_password)"
Write-Host ""
Write-Host "💡 Next steps:" -ForegroundColor Yellow
Write-Host "  1. Update your .env.local with the connection strings above"
Write-Host "  2. Run 'npm install' if you haven't already"
Write-Host "  3. Run 'npm run dev' to start the Next.js development server"
Write-Host "  4. Use 'npm run dev:stop' to stop all services"
Write-Host ""
