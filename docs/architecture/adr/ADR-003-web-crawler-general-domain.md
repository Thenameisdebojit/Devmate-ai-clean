# ADR-003: Implement Web Crawler for General Domain Only

## Status
Accepted

## Context
To build a comprehensive knowledge base for the General domain, we need to crawl and index web content. The crawler should:
- Respect robots.txt and rate limits
- Extract clean content from HTML
- Prioritize high-authority domains
- Only index content for General domain (not other domains)

## Decision
We will implement a web crawler system with the following architecture:

1. **Base Crawler** (`BaseCrawler.ts`): Abstract crawler with common functionality
   - URL queue management (Redis-based)
   - Robots.txt parsing and respect
   - Rate limiting (2s delay per domain)
   - User-agent: `DevmateKREBot/1.0`

2. **Content Extractor** (`ContentExtractor.ts`): Extract clean text from HTML
   - Use `trafilatura` or `cheerio` for parsing
   - Remove ads, navigation, boilerplate
   - Extract metadata (title, author, date)

3. **Crawler Scheduler** (`CrawlerScheduler.ts`): Manage crawl queue and priorities
   - Priority queue (high-authority domains first)
   - Crawl frequency prediction
   - Duplicate URL detection (Bloom filter)

4. **Web Crawler** (`WebCrawler.ts`): Main crawler implementation
   - Fetch HTML with timeout
   - Extract content
   - Emit events for indexing pipeline

5. **Domain Isolation**: Crawler only processes URLs for General domain indexing
   - All crawled documents tagged with `domain: 'general'`
   - Indexed only to General domain indices (Elasticsearch, Weaviate)

## Consequences

### Positive
- **Comprehensive Coverage**: Can build large knowledge base
- **Fresh Content**: Regular crawling keeps content up-to-date
- **Domain Isolation**: Clear separation from other domains
- **Scalable**: Can process thousands of URLs per day

### Negative
- **IP Ban Risk**: Aggressive crawling can get IP banned (mitigated by rate limiting)
- **Resource Usage**: Crawling consumes bandwidth and storage
- **Maintenance**: Need to monitor and adjust crawl frequency
- **Legal**: Must respect robots.txt and terms of service

### Neutral
- **Complexity**: Multiple components to coordinate
- **Storage**: Need storage for raw HTML (future: S3/MinIO)

## Alternatives Considered

1. **No Crawler**: Rely only on user uploads and web search APIs
   - Rejected: Limited coverage, can't build comprehensive knowledge base

2. **Third-Party Crawler**: Use Scrapy Cloud or similar service
   - Rejected: Cost, less control, vendor lock-in

3. **Distributed Crawler**: Use Ray or similar for distributed crawling
   - Deferred: Can be added in Phase 2 if needed

## Implementation Notes
- Base crawler: `lib/kre/crawler/BaseCrawler.ts`
- Content extractor: `lib/kre/crawler/ContentExtractor.ts`
- Scheduler: `lib/kre/crawler/CrawlerScheduler.ts`
- Web crawler: `lib/kre/crawler/WebCrawler.ts`
- API endpoint: `app/api/kre/crawl/route.ts` (admin-only)
- Integration: `lib/kre/crawler/CrawlIndexer.ts` connects to indexing pipeline
