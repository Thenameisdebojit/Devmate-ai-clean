# Scrapy items for General Domain RAG (Phase 1)
import scrapy


class CrawledPageItem(scrapy.Item):
    url = scrapy.Field()
    title = scrapy.Field()
    content = scrapy.Field()
    domain = scrapy.Field()
    links = scrapy.Field()
    content_hash = scrapy.Field()
    word_count = scrapy.Field()
    doc_type = scrapy.Field(default="web")
