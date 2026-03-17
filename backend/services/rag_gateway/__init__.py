"""
General Domain RAG Gateway (Phase 2 – Sprint 8).

Orchestrates: retrieval (search_service) → generation (model_router) → citation verification → hallucination scoring.
Exposes POST /api/v1/search per OpenAPI contract.
"""
