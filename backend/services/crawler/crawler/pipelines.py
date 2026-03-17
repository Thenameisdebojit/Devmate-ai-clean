# Scrapy pipelines - General Domain RAG (Phase 1)
import hashlib
import json

import scrapy
import trafilatura

from .items import CrawledPageItem


class TrafilaturaExtractPipeline:
    """Extract main content with Trafilatura (replaces raw HTML content)."""

    def process_item(self, item, spider):
        if not isinstance(item, CrawledPageItem):
            return item
        raw = item.get("content")
        if isinstance(raw, str) and len(raw) > 100:
            try:
                result = trafilatura.extract(
                    raw,
                    include_comments=False,
                    include_tables=True,
                    output_format="json",
                )
                if result:
                    data = json.loads(result)
                    item["title"] = data.get("title") or item.get("title") or ""
                    item["content"] = data.get("text") or raw
                    item["word_count"] = len((data.get("text") or "").split())
            except Exception:
                item["word_count"] = len(raw.split())
        else:
            item["word_count"] = len((raw or "").split())
        if not item.get("content_hash") and item.get("content"):
            item["content_hash"] = hashlib.sha256(
                item["content"].encode("utf-8", errors="replace")
            ).hexdigest()
        return item


class DeduplicationPipeline:
    """Drop items already seen (by content_hash). Uses in-memory set for single run."""

    def __init__(self):
        self.seen = set()

    def process_item(self, item, spider):
        if not isinstance(item, CrawledPageItem):
            return item
        h = item.get("content_hash")
        if h and h in self.seen:
            raise scrapy.exceptions.DropItem(f"Duplicate content_hash: {h[:16]}...")
        if h:
            self.seen.add(h)
        return item


class RedisQueuePipeline:
    """Push crawled items to Redis list for document processor (optional)."""

    def __init__(self, redis_url, queue_key):
        self.redis_url = redis_url
        self.queue_key = queue_key
        self._client = None

    @classmethod
    def from_crawler(cls, crawler):
        return cls(
            redis_url=crawler.settings.get("REDIS_URL", "redis://localhost:6380/0"),
            queue_key=crawler.settings.get("CRAWL_QUEUE_KEY", "kre-general:crawler:raw_pages"),
        )

    def open_spider(self, spider):
        try:
            import redis
            self._client = redis.from_url(self.redis_url)
            self._client.ping()
        except Exception:
            self._client = None

    def process_item(self, item, spider):
        if not isinstance(item, CrawledPageItem):
            return item
        if self._client is None:
            return item
        try:
            self._client.rpush(
                self.queue_key,
                json.dumps(
                    {
                        "url": item.get("url"),
                        "title": item.get("title"),
                        "content": item.get("content"),
                        "domain": item.get("domain"),
                        "content_hash": item.get("content_hash"),
                        "word_count": item.get("word_count"),
                        "doc_type": item.get("doc_type", "web"),
                    },
                    ensure_ascii=False,
                ),
            )
        except Exception:
            pass
        return item
