# Base spider - General Domain RAG (Phase 1)
import hashlib
from urllib.parse import urlparse

import scrapy
from scrapy.http import HtmlResponse

from crawler.items import CrawledPageItem


class BaseSpider(scrapy.Spider):
    """Base spider: parse HTML, extract links, yield CrawledPageItem."""

    name = "base"
    allowed_domains = []
    start_urls = []
    custom_settings = {}

    def __init__(self, start_urls=None, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if start_urls is not None:
            self.start_urls = list(start_urls)

    def parse(self, response: HtmlResponse, **kwargs):
        if not isinstance(response, HtmlResponse):
            return
        url = response.url
        domain = urlparse(url).netloc or ""
        body = response.text or ""
        content_hash = hashlib.sha256(body.encode("utf-8", errors="replace")).hexdigest()

        title = response.xpath("//title/text()").get() or response.css("title::text").get() or ""

        links = []
        for href in response.css("a[href]::attr(href)").getall():
            try:
                abs_url = response.urljoin(href.strip())
                if abs_url.startswith("http") and not any(
                    abs_url.lower().endswith(x) for x in (".pdf", ".jpg", ".png", ".gif")
                ):
                    links.append(abs_url)
            except Exception:
                pass

        item = CrawledPageItem(
            url=url,
            title=(title or "").strip(),
            content=body,
            domain=domain,
            links=links[:100],
            content_hash=content_hash,
            doc_type="web",
        )
        yield item

        for link in links[:20]:
            if self._is_valid_url(link):
                yield scrapy.Request(link, callback=self.parse, errback=self.errback_http)

    def _is_valid_url(self, url: str) -> bool:
        try:
            p = urlparse(url)
            return bool(p.scheme in ("http", "https") and p.netloc)
        except Exception:
            return False

    def errback_http(self, failure):
        self.logger.debug("Request failed: %s", failure.request.url)
