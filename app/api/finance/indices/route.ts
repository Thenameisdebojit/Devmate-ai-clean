import { NextResponse } from 'next/server'
import YahooFinance from 'yahoo-finance2'

const yahooFinance = new YahooFinance()

/** Yahoo symbol → display name */
const INDICES = [
  { symbol: '^NSEI', name: 'NIFTY 50' },
  { symbol: '^BSESN', name: 'S&P BSE Sensex' },
  { symbol: '^NSEBANK', name: 'Nifty Bank Index' },
] as const

export interface IndexQuote {
  name: string
  symbol: string
  value: string
  change: string
  changePercent: number
  positive: boolean
  raw?: number
}

async function fetchBitcoin(): Promise<IndexQuote | null> {
  try {
    const res = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true',
      { next: { revalidate: 60 } }
    )
    if (!res.ok) return null
    const data = await res.json()
    const btc = data?.bitcoin
    if (!btc) return null
    const change = (btc.usd_24h_change ?? 0) as number
    return {
      name: 'Bitcoin',
      symbol: 'BTC',
      value: `$${Number(btc.usd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 0 })}`,
      change: `${change >= 0 ? '+' : ''}${change.toFixed(2)}%`,
      changePercent: change,
      positive: change >= 0,
      raw: btc.usd,
    }
  } catch {
    return null
  }
}

export async function GET() {
  try {
    const results: IndexQuote[] = []

    for (const { symbol, name } of INDICES) {
      try {
        const q = await yahooFinance.quote(symbol)
        const regular = (q as any).regularMarketPrice ?? (q as any).regularMarketOpen
        const prev = (q as any).regularMarketPreviousClose ?? regular
        const raw = typeof regular === 'number' ? regular : Number(regular) || 0
        const prevNum = typeof prev === 'number' ? prev : Number(prev) || raw
        const changePercent = prevNum ? ((raw - prevNum) / prevNum) * 100 : 0
        const changeStr = `${changePercent >= 0 ? '+' : ''}${changePercent.toFixed(2)}%`
        const valueStr = raw >= 1000
          ? raw.toLocaleString('en-IN', { maximumFractionDigits: 0 })
          : raw.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        results.push({
          name,
          symbol,
          value: name.includes('Bitcoin') ? `$${valueStr}` : valueStr,
          change: changeStr,
          changePercent,
          positive: changePercent >= 0,
          raw,
        })
      } catch (e) {
        console.warn(`[finance/indices] Failed ${symbol}:`, e)
      }
    }

    const btc = await fetchBitcoin()
    if (btc) results.push(btc)

    return NextResponse.json({ indices: results })
  } catch (error: any) {
    console.error('[finance/indices] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to fetch indices' },
      { status: 500 }
    )
  }
}
