# Development Environment Teardown Script for KRE General Domain (PowerShell)
# This script stops and removes all Docker Compose services

Write-Host "🛑 Stopping KRE General Domain Development Services" -ForegroundColor Cyan
Write-Host "==================================================" -ForegroundColor Cyan
Write-Host ""

# Use docker compose (v2) if available, otherwise docker-compose (v1)
$composeCmd = $null
if (docker compose version 2>$null) {
    $composeCmd = "docker compose"
} elseif (Get-Command docker-compose -ErrorAction SilentlyContinue) {
    $composeCmd = "docker-compose"
} else {
    Write-Host "❌ Error: Docker Compose is not installed." -ForegroundColor Red
    exit 1
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Split-Path -Parent $scriptDir
Set-Location $projectRoot

Write-Host "📦 Stopping services..." -ForegroundColor Yellow
Invoke-Expression "$composeCmd -f docker-compose.dev.yml down"

Write-Host ""
# Check for --yes flag for non-interactive mode
if ($args -contains "--yes" -or $args -contains "-y") {
    Write-Host "🧹 Removing volumes (non-interactive mode)..." -ForegroundColor Yellow
    Invoke-Expression "$composeCmd -f docker-compose.dev.yml down -v"
    Write-Host "✅ Volumes removed" -ForegroundColor Green
} else {
    Write-Host "🧹 Cleaning up volumes (optional)..." -ForegroundColor Yellow
    $removeVolumes = Read-Host "Do you want to remove all volumes? This will delete all data. (y/N)"
    if ($removeVolumes -eq "y" -or $removeVolumes -eq "Y") {
        Invoke-Expression "$composeCmd -f docker-compose.dev.yml down -v"
        Write-Host "✅ Volumes removed" -ForegroundColor Green
    } else {
        Write-Host "ℹ️  Volumes preserved. Data will be available on next startup." -ForegroundColor Cyan
    }
}

Write-Host ""
Write-Host "✅ Teardown complete!" -ForegroundColor Green
