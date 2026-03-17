# General Domain RAG – Crawler (Scrapy)

**Phase 1 – Sprint 3.** Scope: general domain only. Does not replace the existing KRE TypeScript crawler (`lib/kre/crawler/`); this pipeline feeds the same indices (ES, Weaviate) via the document processor.

## Structure

- `scrapy.cfg` – Scrapy project config
- `crawler/` – Python package
  - `settings.py` – ROBOTSTXT_OBEY, DOWNLOAD_DELAY, USER_AGENT, pipelines
  - `items.py` – CrawledPageItem
  - `pipelines.py` – Trafilatura extraction, dedupe by content_hash, Redis queue
  - `spiders/base_spider.py` – Base spider (parse HTML, yield item, follow links)
  - `spiders/news_spider.py` – Example (Hacker News)

## Run (from repo root)

Ensure services are up (`make dev-up`). Redis on 6380 is optional (for queue pipeline).

```bash
cd backend
poetry install
cd services/crawler
poetry run scrapy crawl news -s CLOSESPIDER_PAGELIMIT=50
```

Output: items go through pipelines (Trafilatura, dedupe, Redis push). To export to JSON:

```bash
poetry run scrapy crawl news -s CLOSESPIDER_PAGELIMIT=20 -o out.json
```

## Distributed run (Redis URL queue)

Seed URLs can be pushed to Redis and consumed by one or more workers:

```bash
cd backend/services/crawler
poetry run python run_distributed.py --seeds "https://news.ycombinator.com" --limit 30
```

Optional: `--from-queue` to only consume from `kre-general:crawler:url_queue`. For full Ray-based distribution, see Phase 2.

## Environment

- `REDIS_URL` – default `redis://localhost:6380/0` (for RedisQueuePipeline and url queue)
- `CRAWL_QUEUE_KEY` – default `kre-general:crawler:raw_pages` (pipeline output)
- URL queue key for run_distributed: `kre-general:crawler:url_queue`

## Limits

- Use `CLOSESPIDER_PAGELIMIT=100` to cap pages per run for testing.
- Respect robots.txt and DOWNLOAD_DELAY (2s).
