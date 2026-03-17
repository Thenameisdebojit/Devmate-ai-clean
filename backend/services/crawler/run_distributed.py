#!/usr/bin/env python3
"""
Distributed crawler runner - General Domain RAG (Phase 1).
Pushes seed URLs to Redis; runs one or more Scrapy crawls with URLs from Redis.
For full Ray-based distribution, add in Phase 2.
Usage:
  python run_distributed.py --seeds "https://example.com" "https://example.org" --limit 100
  python run_distributed.py --from-queue --limit 50   # consume from Redis queue only
"""
import argparse
import os
import sys

# Add parent path so crawler package is findable when run from backend/services/crawler
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def push_seeds(redis_url: str, queue_key: str, urls: list[str]) -> int:
    import redis
    r = redis.from_url(redis_url)
    for u in urls:
        r.rpush(queue_key, u)
    return len(urls)


def pop_urls(redis_url: str, queue_key: str, limit: int) -> list[str]:
    import redis
    r = redis.from_url(redis_url)
    out = []
    for _ in range(limit):
        u = r.lpop(queue_key)
        if u is None:
            break
        out.append(u.decode("utf-8") if isinstance(u, bytes) else u)
    return out


def run_crawl(start_urls: list[str], page_limit: int) -> None:
    from scrapy.crawler import CrawlerProcess
    from scrapy.utils.project import get_project_settings
    from crawler.spiders.base_spider import BaseSpider

    if not start_urls:
        print("No URLs to crawl")
        return
    settings = get_project_settings()
    settings.set("CLOSESPIDER_PAGELIMIT", page_limit)
    process = CrawlerProcess(settings)
    process.crawl(BaseSpider, start_urls=start_urls)
    process.start()


def main():
    ap = argparse.ArgumentParser(description="General domain RAG distributed crawler runner")
    ap.add_argument("--seeds", nargs="*", help="Seed URLs to push to queue and crawl")
    ap.add_argument("--from-queue", action="store_true", help="Only consume from Redis queue")
    ap.add_argument("--limit", type=int, default=50, help="Max pages per run (default 50)")
    ap.add_argument("--redis-url", default=os.environ.get("REDIS_URL", "redis://localhost:6380/0"))
    ap.add_argument("--queue-key", default=os.environ.get("CRAWL_QUEUE_KEY", "kre-general:crawler:url_queue"))
    args = ap.parse_args()

    if args.seeds:
        n = push_seeds(args.redis_url, args.queue_key, args.seeds)
        print(f"Pushed {n} seed URLs to {args.queue_key}")
    if args.from_queue or args.seeds:
        urls = pop_urls(args.redis_url, args.queue_key, args.limit)
        if urls:
            run_crawl(urls, args.limit)
        else:
            print("No URLs in queue")
    else:
        ap.print_help()
        print("\nExample: python run_distributed.py --seeds https://news.ycombinator.com --limit 20")


if __name__ == "__main__":
    main()
