# Scrapy settings - General Domain RAG (Phase 1)
BOT_NAME = "crawler"
SPIDER_MODULES = ["crawler.spiders"]
NEWSPIDER_MODULE = "crawler.spiders"

ROBOTSTXT_OBEY = True
CONCURRENT_REQUESTS = 16
DOWNLOAD_DELAY = 2
USER_AGENT = "PerplexityGradeBot/1.0 (+https://devmate.ai/bot)"

ITEM_PIPELINES = {
    "crawler.pipelines.TrafilaturaExtractPipeline": 100,
    "crawler.pipelines.DeduplicationPipeline": 200,
    "crawler.pipelines.RedisQueuePipeline": 300,
}

REQUEST_FINGERPRINTER_IMPLEMENTATION = "2.7"
TWISTED_REACTOR = "twisted.inferno.default"
FEED_EXPORT_ENCODING = "utf-8"

# Redis for queue and dedupe (optional; set in env)
REDIS_URL = "redis://localhost:6380/0"
CRAWL_QUEUE_KEY = "kre-general:crawler:raw_pages"
