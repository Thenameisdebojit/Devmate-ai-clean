import { NextRequest, NextResponse } from 'next/server'

const GNEWS_BASE = 'https://gnews.io/api/v4'

export interface MarketSummaryItem {
  id: string
  title: string
  url: string
  source: string
  publishedAt: string
  timeAgo: string
}

function timeAgo(date: Date): string {
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  if (diffMins < 60) return `${diffMins} min ago`
  if (diffHours < 24) return `${diffHours}h ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export async function GET(req: NextRequest) {
  try {
    const apiKey = process.env.GNEWS_API_KEY
    if (!apiKey) {
      return NextResponse.json(
        { items: [], message: 'News API not configured' },
        { status: 200 }
      )
    }

    const url = new URL(`${GNEWS_BASE}/search`)
    url.searchParams.set('apikey', apiKey)
    url.searchParams.set('q', 'stock market OR markets OR Nifty OR Sensex OR earnings')
    url.searchParams.set('max', '10')
    url.searchParams.set('lang', 'en')
    url.searchParams.set('sortby', 'publishedAt')

    const res = await fetch(url.toString(), {
      next: { revalidate: 600 },
      headers: { Accept: 'application/json' },
    })

    if (!res.ok) {
      return NextResponse.json({ items: [] }, { status: 200 })
    }

    const data = await res.json()
    const items: MarketSummaryItem[] = (data.articles || []).slice(0, 8).map((a: any, i: number) => {
      const publishedAt = a.publishedAt ? new Date(a.publishedAt) : new Date()
      return {
        id: a.url || `ms-${i}`,
        title: a.title || '',
        url: a.url || '#',
        source: a.source?.name || 'News',
        publishedAt: publishedAt.toISOString(),
        timeAgo: timeAgo(publishedAt),
      }
    })

    return NextResponse.json({ items, updatedAt: new Date().toISOString() })
  } catch (error: any) {
    console.error('[finance/market-summary] Error:', error)
    return NextResponse.json({ items: [] }, { status: 200 })
  }
}
