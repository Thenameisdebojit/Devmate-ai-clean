-- General Domain RAG – Initial PostgreSQL schema (Phase 1)
-- Database: kre_general_dev (or equivalent)
-- Run once. Idempotent: uses IF NOT EXISTS where supported.

-- Users and authentication
CREATE TABLE IF NOT EXISTS users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    subscription_tier VARCHAR(20) DEFAULT 'free',
    created_at TIMESTAMP DEFAULT NOW(),
    last_login TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- Query history
CREATE TABLE IF NOT EXISTS query_logs (
    query_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(user_id),
    query_text TEXT NOT NULL,
    response_text TEXT,
    model_used VARCHAR(50),
    latency_ms INTEGER,
    num_citations INTEGER,
    hallucination_score FLOAT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_query_logs_user_created ON query_logs(user_id, created_at DESC);

-- Citation tracking
CREATE TABLE IF NOT EXISTS citations (
    citation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    query_id UUID REFERENCES query_logs(query_id),
    source_url TEXT NOT NULL,
    snippet_text TEXT,
    confidence_score FLOAT,
    verification_status VARCHAR(20),
    position_in_response INTEGER
);

-- Document store metadata
CREATE TABLE IF NOT EXISTS documents (
    doc_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    url TEXT UNIQUE,
    title TEXT,
    content_hash VARCHAR(64),
    last_crawled TIMESTAMP,
    domain VARCHAR(255),
    authority_score FLOAT,
    freshness_score FLOAT,
    doc_type VARCHAR(50)
);

CREATE INDEX IF NOT EXISTS idx_documents_domain ON documents(domain);
CREATE INDEX IF NOT EXISTS idx_documents_crawled ON documents(last_crawled DESC);
