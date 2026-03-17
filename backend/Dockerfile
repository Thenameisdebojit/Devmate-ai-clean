# General Domain RAG Backend – multi-service image (Sprint 8)
# Build from repo root: docker build -f backend/Dockerfile .
# Run with different CMD per service (see docker-compose.rag.yml).

FROM python:3.11-slim

WORKDIR /app

# Install poetry
ENV POETRY_VERSION=1.7.1
RUN pip install --no-cache-dir "poetry==$POETRY_VERSION"

# Copy backend into /app/backend so that "backend" package is on PYTHONPATH
COPY backend/pyproject.toml backend/poetry.lock* ./backend/
COPY backend/shared ./backend/shared
COPY backend/services ./backend/services

WORKDIR /app/backend
RUN poetry config virtualenvs.create false \
    && poetry install --no-dev --no-interaction --no-ansi

# Run from /app so that backend is importable
WORKDIR /app
ENV PYTHONPATH=/app
EXPOSE 8010
CMD ["uvicorn", "backend.services.rag_gateway.app:app", "--host", "0.0.0.0", "--port", "8010"]
