#!/bin/bash

# Development Environment Teardown Script for KRE General Domain
# This script stops and removes all Docker Compose services

set -e  # Exit on error

echo "🛑 Stopping KRE General Domain Development Services"
echo "=================================================="

# Use docker compose (v2) if available, otherwise docker-compose (v1)
if docker compose version &> /dev/null; then
    COMPOSE_CMD="docker compose"
else
    COMPOSE_CMD="docker-compose"
fi

cd "$(dirname "$0")/.."

echo ""
echo "📦 Stopping services..."
$COMPOSE_CMD -f docker-compose.dev.yml down

echo ""
# Check for --yes flag for non-interactive mode
if [[ "$1" == "--yes" ]] || [[ "$1" == "-y" ]]; then
    echo "🧹 Removing volumes (non-interactive mode)..."
    $COMPOSE_CMD -f docker-compose.dev.yml down -v
    echo "✅ Volumes removed"
else
    echo "🧹 Cleaning up volumes (optional)..."
    read -p "Do you want to remove all volumes? This will delete all data. (y/N): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        $COMPOSE_CMD -f docker-compose.dev.yml down -v
        echo "✅ Volumes removed"
    else
        echo "ℹ️  Volumes preserved. Data will be available on next startup."
    fi
fi

echo ""
echo "✅ Teardown complete!"
