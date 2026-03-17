# Example news spider - General Domain RAG (Phase 1)
from crawler.spiders.base_spider import BaseSpider


class NewsSpider(BaseSpider):
    """Example spider: Hacker News front page and first-level links."""

    name = "news"
    allowed_domains = ["news.ycombinator.com"]
    start_urls = ["https://news.ycombinator.com/"]

    def parse(self, response, **kwargs):
        # Yield front page as one item
        for item in super().parse(response, **kwargs):
            yield item
        # Follow story links (HN-specific)
        for href in response.css(".titleline > a::attr(href)").getall():
            try:
                url = response.urljoin(href.strip())
                if url.startswith("http") and "news.ycombinator.com" not in url:
                    yield response.follow(url, callback=self.parse, errback=self.errback_http)
            except Exception:
                pass
