import * as cheerio from 'cheerio'

export type RssCategory =
  | 'general'
  | 'technology'
  | 'business'
  | 'entertainment'
  | 'sports'
  | 'science'
  | 'health'

export interface RssArticle {
  id: string
  title: string
  description: string
  url: string
  image?: string
  source: string
  sourceUrl?: string
  publishedAt: string
}

const DEFAULT_PARAMS = {
  // Bias to India + English (works well for most users; override if needed later)
  hl: 'en-IN',
  gl: 'IN',
  ceid: 'IN:en',
} as const

function buildGoogleNewsRssUrl(category: RssCategory): string {
  const base =
    category === 'general'
      ? 'https://news.google.com/rss'
      : `https://news.google.com/rss/headlines/section/topic/${category.toUpperCase()}`

  const url = new URL(base)
  url.searchParams.set('hl', DEFAULT_PARAMS.hl)
  url.searchParams.set('gl', DEFAULT_PARAMS.gl)
  url.searchParams.set('ceid', DEFAULT_PARAMS.ceid)
  return url.toString()
}

function extractImageFromHtml(html: string): string | undefined {
  if (!html) return undefined
  const match = html.match(/<img[^>]+src="([^"]+)"/i)
  return match?.[1]
}

function normalizeUrl(u?: string | null): string | undefined {
  if (!u) return undefined
  const url = u.trim()
  if (!url) return undefined
  // Some feeds use protocol-relative URLs.
  if (url.startsWith('//')) return `https:${url}`
  return url
}

function isLikelyImageAsset(url?: string | null): boolean {
  if (!url) return false
  const u = url.toLowerCase()
  // Common image extensions
  if (u.match(/\.(jpg|jpeg|png|gif|webp|avif|svg)(\?|$)/)) return true
  // Known Google image/CDN hosts
  if (u.includes('lh3.googleusercontent.com')) return true
  if (u.includes('gstatic.com')) return true
  return false
}

function isLikelyPlaceholderImage(url?: string): boolean {
  if (!url) return true
  const u = url.toLowerCase()
  // Common Google News / Google logo placeholders
  if (u.includes('gstatic.com') && u.includes('google')) return true
  if (u.includes('news.google.com')) return true
  if (u.includes('googleusercontent.com') && u.includes('gstatic')) return true
  if (u.includes('logo') && u.includes('google')) return true
  if (u.endsWith('.svg')) return true
  return false
}

function stripHtml(html: string): string {
  if (!html) return ''
  const $ = cheerio.load(html)
  return $.text().replace(/\s+/g, ' ').trim()
}

function splitTitleAndSource(rawTitle: string): { title: string; source: string } {
  // Google News RSS often uses: "Headline - Source"
  const parts = rawTitle.split(' - ')
  if (parts.length >= 2) {
    const source = parts.pop()!.trim()
    const title = parts.join(' - ').trim()
    return { title, source }
  }
  return { title: rawTitle.trim(), source: 'News' }
}

async function fetchTextWithTimeout(url: string, timeoutMs: number): Promise<string> {
  const controller = new AbortController()
  const t = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        // Some sites require a UA to return full HTML
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      redirect: 'follow',
      next: { revalidate: 300 },
    })
    return await res.text()
  } finally {
    clearTimeout(t)
  }
}

async function resolvePublisherUrl(url: string): Promise<string> {
  // If it's already not a Google News link, keep it.
  try {
    const u = new URL(url)
    if (u.hostname !== 'news.google.com') return url
  } catch {
    return url
  }

  try {
    const controller = new AbortController()
    const t = setTimeout(() => controller.abort(), 2500)
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        redirect: 'follow',
        next: { revalidate: 300 },
      })

      // If fetch followed redirects to publisher, use final URL.
      if (res.url && res.url !== url) {
        try {
          const final = new URL(res.url)
          const finalUrl = final.toString()
          if (
            final.hostname !== 'news.google.com' &&
            !isLikelyImageAsset(finalUrl)
          ) {
            return finalUrl
          }
        } catch {
          // ignore
        }
      }

      const html = await res.text()
      const $ = cheerio.load(html)

      // Prefer canonical publisher URL if present.
      const canonical = $('link[rel="canonical"]').attr('href')
      if (canonical) {
        const normalized = normalizeUrl(canonical)
        if (normalized && !isLikelyImageAsset(normalized)) {
          try {
            const cUrl = new URL(normalized)
            if (cUrl.hostname !== 'news.google.com') return normalized
          } catch {
            // ignore
          }
        }
      }

      // Try meta refresh
      const refreshMatch = html.match(/http-equiv=["']refresh["'][^>]*content=["'][^"']*url=([^"'>]+)["']/i)
      if (refreshMatch?.[1]) {
        const normalized = normalizeUrl(refreshMatch[1].replace(/^'+|'+$/g, ''))
        if (normalized && !isLikelyImageAsset(normalized)) return normalized
      }

      // Try extracting a `url=` query parameter embedded in links
      const urlParamMatch = html.match(/url=(https?:%2F%2F[^&"'<>]+)/i)
      if (urlParamMatch?.[1]) {
        const decoded = decodeURIComponent(urlParamMatch[1])
        const normalized = normalizeUrl(decoded)
        if (normalized && !isLikelyImageAsset(normalized)) return normalized
      }

      // As a last resort, try first non-google https link in the page.
      const linkMatch = html.match(/https?:\/\/(?!news\.google\.com)[^\s"'<>]+/i)
      if (linkMatch?.[0]) {
        const normalized = normalizeUrl(linkMatch[0])
        if (normalized && !isLikelyImageAsset(normalized)) return normalized
      }
    } finally {
      clearTimeout(t)
    }
  } catch {
    // ignore
  }

  return url
}

async function resolveOgImage(url: string): Promise<string | undefined> {
  try {
    const html = await fetchTextWithTimeout(url, 2500)
    const $ = cheerio.load(html)

    const candidates = [
      $('meta[property="og:image"]').attr('content'),
      $('meta[property="og:image:secure_url"]').attr('content'),
      $('meta[name="twitter:image"]').attr('content'),
      $('meta[name="twitter:image:src"]').attr('content'),
      $('link[rel="image_src"]').attr('href'),
    ]

    for (const c of candidates) {
      const normalized = normalizeUrl(c)
      if (normalized && !isLikelyPlaceholderImage(normalized)) return normalized
    }
  } catch {
    // best-effort
  }
  return undefined
}

async function asyncPool<T, R>(
  limit: number,
  items: T[],
  iteratorFn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const ret: Promise<R>[] = []
  const executing: Promise<any>[] = []

  for (let i = 0; i < items.length; i++) {
    const p = Promise.resolve().then(() => iteratorFn(items[i], i))
    ret.push(p)

    if (limit <= items.length) {
      const e: Promise<any> = p.then(() => executing.splice(executing.indexOf(e), 1))
      executing.push(e)
      if (executing.length >= limit) {
        await Promise.race(executing)
      }
    }
  }

  return Promise.all(ret)
}

export async function fetchGoogleNewsRss(category: RssCategory, max: number): Promise<RssArticle[]> {
  const url = buildGoogleNewsRssUrl(category)
  const res = await fetch(url, {
    next: { revalidate: 300 },
    headers: { Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8' },
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`RSS fetch failed (${res.status}): ${text || res.statusText}`)
  }

  const xml = await res.text()
  const $ = cheerio.load(xml, { xmlMode: true })

  const items = $('item')
    .toArray()
    .slice(0, Math.max(1, max))
    .map((el) => {
      const $item = $(el)
      const rawTitle = $item.find('title').first().text() || ''
      const link = $item.find('link').first().text() || ''
      const pubDate = $item.find('pubDate').first().text() || ''
      const descriptionHtml = $item.find('description').first().text() || ''
      const encodedHtml =
        $item.find('content\\:encoded').first().text() ||
        $item.find('encoded').first().text() ||
        ''

      // Prefer media:content / enclosure when present; otherwise fall back to HTML parsing.
      const mediaUrl =
        normalizeUrl($item.find('media\\:content').first().attr('url')) ||
        normalizeUrl($item.find('media\\:thumbnail').first().attr('url')) ||
        normalizeUrl($item.find('enclosure').first().attr('url')) ||
        normalizeUrl($item.find('media\\:group media\\:content').first().attr('url'))

      const { title, source } = splitTitleAndSource(rawTitle)
      const description = stripHtml(descriptionHtml)
      const image =
        mediaUrl ||
        extractImageFromHtml(encodedHtml) ||
        extractImageFromHtml(descriptionHtml)

      const publishedAt = pubDate ? new Date(pubDate) : new Date()

      return {
        id: link || `${title}-${publishedAt.toISOString()}`,
        title,
        description,
        url: link,
        image,
        source,
        publishedAt: publishedAt.toISOString(),
      } satisfies RssArticle
    })

  const filtered = items.filter((i) => Boolean(i.url))

  // Best-effort: resolve OG image for items missing an image (limit work to first few to keep it fast)
  const toResolve = filtered.slice(0, Math.min(filtered.length, 10))
  const resolved = await asyncPool(4, toResolve, async (item) => {
    const publisherUrl = await resolvePublisherUrl(item.url)
    const hasGoodImage = item.image && !isLikelyPlaceholderImage(item.image)
    const og = hasGoodImage ? undefined : await resolveOgImage(publisherUrl)
    let sourceUrl: string | undefined
    try {
      const parsed = new URL(publisherUrl || item.url)
      sourceUrl = `${parsed.protocol}//${parsed.host}`
    } catch {
      sourceUrl = undefined
    }
    return {
      ...item,
      url: publisherUrl || item.url,
      sourceUrl,
      // keep original id so we can merge by id below
      image: og || (hasGoodImage ? item.image : undefined),
    }
  })

  // Merge resolved back into list
  const resolvedById = new Map(resolved.map((r) => [r.id, r]))
  return filtered.map((i) => resolvedById.get(i.id) || i)
}

