import { NextResponse } from 'next/server'
import YahooFinance from 'yahoo-finance2'

const yahooFinance = new YahooFinance()

const DEFAULT_SYMBOLS = [
  { symbol: 'INFY.NS', name: 'Infosys Limited' },
  { symbol: 'TATATECH.NS', name: 'Tata Technologies Limited' },
  { symbol: 'RELIANCE.NS', name: 'Reliance Industries Limited' },
  { symbol: 'ICICIGI.NS', name: 'ICICI Lombard General Insurance' },
  { symbol: 'HDFCBANK.NS', name: 'HDFC Bank Limited' },
]

export interface WatchlistRow {
  name: string
  symbol: string
  ticker: string
  price: string
  change: string
  positive: boolean
}

export async function GET() {
  try {
    const rows: WatchlistRow[] = []
    for (const { symbol, name } of DEFAULT_SYMBOLS) {
      try {
        const q = await yahooFinance.quote(symbol)
        const regular = (q as any).regularMarketPrice ?? (q as any).regularMarketOpen
        const prev = (q as any).regularMarketPreviousClose ?? regular
        const raw = typeof regular === 'number' ? regular : Number(regular) || 0
        const prevNum = typeof prev === 'number' ? prev : Number(prev) || raw
        const changePercent = prevNum ? ((raw - prevNum) / prevNum) * 100 : 0
        const ticker = symbol.replace('.NS', '').replace('.BO', '')
        rows.push({
          name,
          symbol,
          ticker,
          price: raw >= 1000
            ? `₹${raw.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
            : `₹${raw.toFixed(2)}`,
          change: `${changePercent >= 0 ? '+' : ''}${changePercent.toFixed(2)}%`,
          positive: changePercent >= 0,
        })
      } catch (e) {
        console.warn(`[finance/watchlist] Failed ${symbol}:`, e)
      }
    }
    return NextResponse.json({ watchlist: rows })
  } catch (error: any) {
    console.error('[finance/watchlist] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to fetch watchlist' },
      { status: 500 }
    )
  }
}
