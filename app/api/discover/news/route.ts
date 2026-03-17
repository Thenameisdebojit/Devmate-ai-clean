import { NextRequest, NextResponse } from 'next/server'
import { fetchGoogleNewsRss, type RssCategory } from '@/lib/discover/googleNewsRss'

export const runtime = 'nodejs'

const GNEWS_BASE = 'https://gnews.io/api/v4'

/** Map UI topics to GNews category. GNews: general, world, nation, business, technology, entertainment, sports, science, health */
const CATEGORY_MAP: Record<string, string> = {
  'for-you': 'general',
  'top': 'general',
  'Tech & Science': 'technology',
  'Business': 'business',
  'Arts & Culture': 'entertainment',
  'Sports': 'sports',
  'Entertainment': 'entertainment',
  'Science': 'science',
  'Health': 'health',
}

export interface DiscoverArticle {
  id: string
  title: string
  description: string
  url: string
  image: string
  source: string
  sourceUrl?: string
  sourcesCount?: number
  publishedAt: string
  timeAgo: string
}

function timeAgo(date: Date): string {
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)
  if (diffMins < 60) return `${diffMins}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  if (diffDays < 7) return `${diffDays}d ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function clampMax(v: number, max: number) {
  if (!Number.isFinite(v)) return max
  return Math.min(Math.max(1, v), max)
}

function normalizeUpstreamError(payload: any): string {
  if (!payload) return ''
  if (typeof payload === 'string') return payload
  if (Array.isArray(payload.errors)) return payload.errors.filter(Boolean).join(' ')
  if (typeof payload.message === 'string') return payload.message
  if (typeof payload.error === 'string') return payload.error
  return ''
}

function toRssCategory(gnewsCategory: string): RssCategory {
  switch (gnewsCategory) {
    case 'technology':
    case 'business':
    case 'entertainment':
    case 'sports':
    case 'science':
    case 'health':
      return gnewsCategory
    default:
      return 'general'
  }
}

export async function GET(req: NextRequest) {
  try {
    const apiKey = process.env.GNEWS_API_KEY
    const { searchParams } = new URL(req.url)
    const topic = searchParams.get('topic') || 'for-you'
    const category = CATEGORY_MAP[topic] || 'general'
    const max = clampMax(Number(searchParams.get('max')) || 20, 20)

    // If key missing, always fall back to RSS so Discover still works.
    if (!apiKey) {
      console.warn('[discover/news] GNEWS_API_KEY missing; serving RSS fallback', { topic, category, max })
      const rssCategory = toRssCategory(category)
      const rss = await fetchGoogleNewsRss(rssCategory, max)
      const articles: DiscoverArticle[] = rss.map((a) => {
        const publishedAt = a.publishedAt ? new Date(a.publishedAt) : new Date()
        return {
          id: a.id,
          title: a.title,
          description: a.description,
          url: a.url,
          image: a.image || '/news-default-general.svg',
          source: a.source,
          sourceUrl: a.sourceUrl,
          sourcesCount: 1,
          publishedAt: publishedAt.toISOString(),
          timeAgo: timeAgo(publishedAt),
        }
      })
      return NextResponse.json({
        articles,
        meta: {
          provider: 'rss',
          notice: 'GNEWS_API_KEY not configured; using RSS fallback.',
        },
      })
    }

    // Log that key exists (but not the key itself)
    console.log('[discover/news] GNEWS_API_KEY found, length:', apiKey.length)

    console.log('[discover/news] Fetching news:', { topic, category, max })

    const url = new URL(`${GNEWS_BASE}/top-headlines`)
    url.searchParams.set('apikey', apiKey)
    url.searchParams.set('category', category)
    url.searchParams.set('max', String(max))
    url.searchParams.set('lang', 'en')

    const res = await fetch(url.toString(), {
      next: { revalidate: 300 }, // 5 min cache
      headers: { 'Accept': 'application/json' },
    })

    if (!res.ok) {
      let errorDetails = ''
      try {
        const errorData = await res.json()
        errorDetails = normalizeUpstreamError(errorData) || JSON.stringify(errorData)
      } catch {
        const text = await res.text()
        errorDetails = text || `HTTP ${res.status}`
      }
      
      console.error('[discover/news] GNews API error:', {
        status: res.status,
        statusText: res.statusText,
        details: errorDetails,
        category,
      })

      // If GNews is blocked (unverified account / forbidden / rate limit / downtime),
      // fall back to Google News RSS so Discover still shows real news.
      const rssCategory = toRssCategory(category)
      try {
        console.warn('[discover/news] Falling back to RSS due to GNews error', { status: res.status, errorDetails })
        const rss = await fetchGoogleNewsRss(rssCategory, max)
        const articles: DiscoverArticle[] = rss.map((a) => {
          const publishedAt = a.publishedAt ? new Date(a.publishedAt) : new Date()
          return {
            id: a.id,
            title: a.title,
            description: a.description,
            url: a.url,
            image: a.image || '/news-default-general.svg',
            source: a.source,
            sourceUrl: a.sourceUrl,
            sourcesCount: 1,
            publishedAt: publishedAt.toISOString(),
            timeAgo: timeAgo(publishedAt),
          }
        })

        return NextResponse.json({
          articles,
          meta: {
            provider: 'rss',
            warning: 'GNews API is unavailable; showing RSS fallback news.',
            gnews: { status: res.status, details: errorDetails },
          },
        })
      } catch (rssErr: any) {
        // If RSS fallback also fails, then return the original error.
        const userMessage =
          res.status === 401
            ? 'Invalid API key. Please check your GNEWS_API_KEY.'
            : res.status === 429
              ? 'Rate limit exceeded. Please try again later.'
              : res.status === 403
                ? 'API access forbidden. Please check your GNews account status.'
                : res.status >= 500
                  ? 'GNews API is temporarily unavailable. Please try again later.'
                  : 'Failed to fetch news'

        return NextResponse.json(
          {
            error: userMessage,
            details: errorDetails,
            statusCode: res.status,
            rssFallbackError: rssErr?.message || 'RSS fallback failed',
          },
          { status: res.status === 401 ? 401 : res.status >= 500 ? 502 : res.status }
        )
      }
    }

    const data = await res.json()
    
    if (!data.articles || !Array.isArray(data.articles)) {
      console.warn('[discover/news] Unexpected response format:', data)
      return NextResponse.json(
        { error: 'Invalid response from news API', details: 'Response missing articles array' },
        { status: 502 }
      )
    }

    const articles: DiscoverArticle[] = data.articles.map((a: any, i: number) => {
      const publishedAt = a.publishedAt ? new Date(a.publishedAt) : new Date()
      return {
        id: a.url || `article-${i}`,
        title: a.title || '',
        description: a.description || '',
        url: a.url || '#',
        image: a.image || '/news-default-general.svg',
        source: a.source?.name || 'News',
        sourcesCount: 1,
        publishedAt: publishedAt.toISOString(),
        timeAgo: timeAgo(publishedAt),
      }
    })

    console.log('[discover/news] Successfully fetched', articles.length, 'articles')
    return NextResponse.json({ articles, meta: { provider: 'gnews' } })
  } catch (error: any) {
    console.error('[discover/news] Unexpected error:', error)
    return NextResponse.json(
      { 
        error: 'Failed to fetch news', 
        details: error.message || 'Unknown error',
        type: error.name || 'Error',
      },
      { status: 500 }
    )
  }
}
