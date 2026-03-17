/**
 * Content Extractor for KRE General Domain
 * Extracts clean text from HTML using trafilatura or cheerio
 */

import { BaseCrawler, CrawledPage } from './BaseCrawler'

export class ContentExtractor {
  /**
   * Extract clean content from HTML
   * Uses trafilatura if available, falls back to cheerio
   */
  async extract(html: string, url: string): Promise<{
    title: string
    content: string
    metadata: CrawledPage['metadata']
    links: string[]
  }> {
    try {
      // Try trafilatura first (better at removing boilerplate)
      return await this.extractWithTrafilatura(html, url)
    } catch (error) {
      // Fallback to cheerio
      console.warn('[ContentExtractor] Trafilatura failed, using cheerio fallback')
      return await this.extractWithCheerio(html, url)
    }
  }

  /**
   * Extract using trafilatura (Python library, requires subprocess or API)
   * For now, we'll use a Node.js alternative approach
   */
  private async extractWithTrafilatura(html: string, url: string): Promise<{
    title: string
    content: string
    metadata: CrawledPage['metadata']
    links: string[]
  }> {
    // Since trafilatura is Python-based, we'll use cheerio for now
    // In production, could use a Python microservice or Node.js alternative
    throw new Error('Trafilatura not available, using cheerio')
  }

  /**
   * Extract using cheerio (Node.js HTML parser)
   */
  private async extractWithCheerio(html: string, url: string): Promise<{
    title: string
    content: string
    metadata: CrawledPage['metadata']
    links: string[]
  }> {
    try {
      // Dynamic import to avoid bundling issues
      const cheerio = await import('cheerio')
      const $ = cheerio.load(html)

      // Extract title
      let title = $('title').text().trim() || 
                  $('meta[property="og:title"]').attr('content') ||
                  $('h1').first().text().trim() ||
                  'Untitled'

      // Remove script, style, and other non-content elements
      $('script, style, noscript, iframe, embed, object').remove()
      $('nav, header, footer, aside, .sidebar, .navigation, .menu').remove()
      $('.ad, .advertisement, .ads, [class*="ad-"], [id*="ad-"]').remove()

      // Extract main content
      // Try common content selectors
      let content = ''
      const contentSelectors = [
        'article',
        'main',
        '[role="main"]',
        '.content',
        '.post-content',
        '.entry-content',
        '#content',
        '#main-content',
      ]

      for (const selector of contentSelectors) {
        const element = $(selector).first()
        if (element.length > 0 && element.text().trim().length > 100) {
          content = element.text().trim()
          break
        }
      }

      // Fallback to body if no content found
      if (!content || content.length < 100) {
        content = $('body').text().trim()
      }

      // Clean up content
      content = this.cleanText(content)

      // Extract metadata with improved language detection
      const detectedLanguage = this.detectLanguage(content, $)
      
      const metadata: CrawledPage['metadata'] = {
        author: $('meta[name="author"]').attr('content') ||
                $('[rel="author"]').text().trim() ||
                $('meta[property="article:author"]').attr('content') ||
                undefined,
        publishedDate: $('meta[property="article:published_time"]').attr('content') ||
                      $('meta[property="article:modified_time"]').attr('content') ||
                      $('time[datetime]').attr('datetime') ||
                      $('time').attr('datetime') ||
                      $('meta[name="date"]').attr('content') ||
                      undefined,
        language: detectedLanguage,
        wordCount: content.split(/\s+/).length,
      }

      // Extract links
      const links: string[] = []
      $('a[href]').each((_, element) => {
        const href = $(element).attr('href')
        if (href) {
          try {
            // Resolve relative URLs
            const absoluteUrl = new URL(href, url).href
            links.push(absoluteUrl)
          } catch {
            // Invalid URL, skip
          }
        }
      })

      return {
        title,
        content,
        metadata,
        links: [...new Set(links)], // Deduplicate
      }
    } catch (error: any) {
      console.error('[ContentExtractor] Cheerio extraction failed:', error.message)
      throw new Error(`Content extraction failed: ${error.message}`)
    }
  }

  /**
   * Clean extracted text
   */
  private cleanText(text: string): string {
    return text
      .replace(/\s+/g, ' ') // Multiple spaces to single space
      .replace(/\n\s*\n/g, '\n\n') // Multiple newlines to double newline
      .trim()
  }

  /**
   * Detect language from HTML and content
   */
  private detectLanguage(content: string, $: any): string {
    // Try HTML lang attribute first
    const htmlLang = $('html').attr('lang')
    if (htmlLang) {
      return htmlLang.split('-')[0].toLowerCase() // Extract primary language code
    }

    // Try meta tag
    const metaLang = $('meta[http-equiv="content-language"]').attr('content')
    if (metaLang) {
      return metaLang.split(',')[0].split('-')[0].toLowerCase()
    }

    // Basic heuristic: check for common non-English characters
    // This is a simple check - for production, use a proper language detection library
    const nonAsciiRatio = (content.match(/[^\x00-\x7F]/g) || []).length / content.length
    
    if (nonAsciiRatio > 0.1) {
      // Check for common language patterns
      if (/[\u4e00-\u9fff]/.test(content)) return 'zh' // Chinese
      if (/[\u3040-\u309f\u30a0-\u30ff]/.test(content)) return 'ja' // Japanese
      if (/[\u0400-\u04ff]/.test(content)) return 'ru' // Russian
      if (/[\u0600-\u06ff]/.test(content)) return 'ar' // Arabic
    }

    // Default to English
    return 'en'
  }

  /**
   * Validate content quality
   * Checks minimum length, word count, and basic quality metrics
   */
  validateContent(content: string, minLength: number = 200): boolean {
    const trimmed = content.trim()
    
    // Check minimum length
    if (trimmed.length < minLength) {
      return false
    }

    // Check word count (at least 30 words)
    const wordCount = trimmed.split(/\s+/).filter(w => w.length > 0).length
    if (wordCount < 30) {
      return false
    }

    // Check for too much whitespace (likely not real content)
    const whitespaceRatio = (trimmed.match(/\s/g) || []).length / trimmed.length
    if (whitespaceRatio > 0.5) {
      return false
    }

    return true
  }
}
