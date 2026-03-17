# Weaviate Schema – General Domain RAG

**Scope:** General domain only. Collection/class names are isolated from other domains (ADR-002, ADR-004).

**Weaviate:** Local dev `http://localhost:8081` (docker-compose); production TBD.

---

## Document collection (conceptual)

Used for vector search over crawled and uploaded content. Create via Weaviate API or console.

| Property | Data type | Description |
|----------|-----------|-------------|
| content | text | Chunk text (vectorized) |
| title | string | Document title |
| url | string | Source URL |
| domain | string | Domain name |
| publishedDate | date | Publication date |
| authorityScore | number | 0–1 |
| documentType | string | web, academic, news, pdf |
| chunk_index | int | Position in original doc |

**Vectorizer:** `text2vec-transformers` (e.g. sentence-transformers/bge-large-en-v1.5 or MiniLM for local dev).

**Distance:** cosine.

---

## UserDocument collection (optional)

For user-uploaded files (PDF, images) so they are searchable only in that user’s context. Include `userId` in the schema and filter by it at query time.

---

## Index naming

- **General domain:** `Document` or `GeneralDocument` (match existing KRE naming in code).
- Do not share collections with other domains.

---

## Creation (example)

Create via Weaviate REST/GraphQL after Weaviate is up. Example (adapt to your Weaviate version):

```json
{
  "class": "GeneralDocument",
  "vectorizer": "text2vec-transformers",
  "moduleConfig": {
    "text2vec-transformers": {
      "vectorizeClassName": false
    }
  },
  "properties": [
    { "name": "content", "dataType": ["text"] },
    { "name": "title", "dataType": ["string"] },
    { "name": "url", "dataType": ["string"] },
    { "name": "domain", "dataType": ["string"] },
    { "name": "publishedDate", "dataType": ["date"] },
    { "name": "authorityScore", "dataType": ["number"] },
    { "name": "documentType", "dataType": ["string"] },
    { "name": "chunk_index", "dataType": ["int"] }
  ]
}
```
