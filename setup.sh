#!/usr/bin/env bash
# Phase 1 - General Domain RAG: One-command development environment setup
# Runs the full KRE General Domain dev setup (Docker Compose + health checks)
# Does not modify other domains or API routes.

set -e
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec "$SCRIPT_DIR/scripts/dev-setup.sh"
