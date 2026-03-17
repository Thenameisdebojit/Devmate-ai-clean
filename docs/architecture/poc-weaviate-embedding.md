# PoC: Weaviate + Embedding (General Domain)

**Purpose:** Validate vector search latency and recall for the general domain index.  
**Scope:** General domain only; uses Weaviate collection `GeneralDocument` or equivalent.

## Local setup

1. Start services: `make dev-up` (includes Weaviate on port 8081 and text2vec-transformers on 8082).
2. Create the collection (if not already): use Weaviate REST or the schema in [weaviate-schema-general.md](weaviate-schema-general.md).
3. Index sample documents via Weaviate API (e.g. `POST /v1/objects` with class `GeneralDocument` and text).
4. Query: `POST /v1/graphql` with `nearText { concepts: ["your query"] }` or REST vector search.

## Validation targets (from Phase 1 plan)

- **Embedding latency:** ~3 ms per document (batch 32 on GPU; locally may be higher).
- **Search latency (P95):** &lt; 200 ms.
- **Recall@10:** Target 0.84 (measured against a golden set; optional for PoC).

## Existing implementation

The current KRE in `lib/kre/` already uses Weaviate and hybrid search (BM25 + Weaviate). This PoC confirms that:

- Weaviate is suitable as the vector store for the general domain.
- Adding an embedding pipeline (e.g. bge-large-en-v1.5) in the backend will follow the same pattern (embed → index → search).

## Optional: standalone script

To run a minimal Weaviate index + search without the full app:

- Install Weaviate client: `pip install weaviate-client`.
- Use Weaviate’s built-in vectorizer or an external embedding service; see Weaviate docs for `text2vec-transformers` or `text2vec-openai`.

No new repo code is required for this PoC beyond the schema doc and the existing KRE integration.
