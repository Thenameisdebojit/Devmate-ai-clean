# vLLM Setup Guide

## Overview

vLLM is a high-performance LLM inference engine that provides cost-effective, self-hosted model serving. This guide covers setup for the KRE General domain.

## Prerequisites

- GPU with CUDA support (recommended: NVIDIA A100, H100, or similar)
- Docker and Docker Compose
- At least 80GB GPU memory for Llama 3.3 70B

## Installation

### Option 1: Docker Compose (Recommended)

Add to `docker-compose.dev.yml`:

```yaml
services:
  kre-general-vllm:
    image: vllm/vllm-openai:latest
    container_name: kre-general-vllm
    ports:
      - "8000:8000"
    environment:
      - MODEL=meta-llama/Llama-3.3-70B-Instruct
      - GPU_MEMORY_UTILIZATION=0.9
      - MAX_MODEL_LEN=4096
    deploy:
      resources:
        reservations:
          devices:
            - driver: nvidia
              count: all
              capabilities: [gpu]
    networks:
      - kre-general-network
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8000/health"]
      interval: 30s
      timeout: 10s
      retries: 3
```

### Option 2: Direct Installation

```bash
pip install vllm
vllm serve meta-llama/Llama-3.3-70B-Instruct --port 8000
```

## Configuration

Set environment variables:

```bash
VLLM_ENABLED=true
VLLM_URL=http://localhost:8000
VLLM_MODEL=meta-llama/Llama-3.3-70B-Instruct
VLLM_TIMEOUT=30000
```

## Health Check

The vLLM client automatically performs health checks:

```typescript
import { getVLLMClient } from '@/lib/kre/inference/VLLMClient'

const vllmClient = getVLLMClient()
const isHealthy = await vllmClient.healthCheck()
```

## API Compatibility

vLLM provides OpenAI-compatible API:

- `/v1/completions` - Text completion
- `/health` - Health check endpoint

## Fallback Behavior

If vLLM is unavailable or unhealthy, the system automatically falls back to:
1. OpenAI GPT-4o (if API key available)
2. Gemini 2.0 Flash (if API key available)

## Monitoring

Health monitoring is handled by `ModelHealthMonitor`:
- Automatic health checks every 30 seconds
- Circuit breaker pattern for failures
- Latency tracking

## Troubleshooting

### vLLM not starting
- Check GPU availability: `nvidia-smi`
- Verify Docker GPU access: `docker run --rm --gpus all nvidia/cuda:11.0.3-base-ubuntu20.04 nvidia-smi`

### Health check fails
- Verify vLLM is running: `curl http://localhost:8000/health`
- Check logs: `docker logs kre-general-vllm`

### Generation timeout
- Increase `VLLM_TIMEOUT` (default: 30000ms)
- Check GPU memory usage
- Reduce `MAX_MODEL_LEN` if needed
