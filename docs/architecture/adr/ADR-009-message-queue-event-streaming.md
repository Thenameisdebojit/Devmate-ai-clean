# ADR-009: Apache Kafka for Event Streaming (General Domain Pipeline)

## Status
Accepted

## Context
The general-domain RAG pipeline has asynchronous flows:
- **Document indexing**: Crawl → extract → chunk → embed → index (BM25 + vector)
- **Citation verification**: After LLM response, verify claims against sources
- **Analytics**: Query logs, hallucination scores, A/B events

We need a durable, scalable way to pass events between services without tight request/response coupling. This applies to the **general domain backend** only.

## Decision
We will use **Apache Kafka** for event streaming between general-domain backend services (crawler → document processor → indexer, etc.). Local development may use a lightweight alternative (e.g. Redis Streams or in-process queue) until Kafka is introduced in deployment.

- **Topics (conceptual)**: `documents.raw`, `documents.processed`, `documents.indexed`, `search.events`
- **Consumers**: Document processor, indexing service, analytics (Phase 2+)
- **Existing KRE**: Unchanged; KRE in Next.js does not require Kafka today

## Consequences

### Positive
- **Durability**: Events persisted; replay possible
- **Throughput**: Handles high document and query volume
- **Decoupling**: Services can scale independently; backpressure via consumer lag
- **Aligns with Phase 1 plan**: Architecture doc specifies Kafka for event streaming

### Negative
- **Operational complexity**: Kafka cluster to run and monitor
- **Local dev**: Heavier; we may use Redis Streams or a single-node Kafka for dev (Phase 2)

### Neutral
- **Redis Streams**: Acceptable for dev or low-scale; we document Kafka as the production choice

## Alternatives Considered

1. **RabbitMQ**: Rejected – less suited to high-throughput log-style streaming; Kafka’s partitioning fits our indexing pipeline.
2. **Redis Streams only**: Rejected for production – less durable and fewer operational tools than Kafka; ok for dev.
3. **SQS/SNS**: Rejected – we want open-source and multi-cloud portability; Kafka keeps options open.

## Implementation Notes
- Kafka will be added in Phase 2 when we implement the full crawl → index pipeline
- Backend services (document-processor, indexing) will consume from Kafka; crawler and upload API will produce
- General domain only; no change to existing chat or RAG queues (e.g. BullMQ) used by other flows
