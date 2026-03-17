# Discover & Finance Backend (Real Data)

The General Discover and Finance section pages use real data from external APIs. Configure the following environment variables for full functionality.

## Discover (News)

| Variable | Required | Description |
|----------|----------|-------------|
| `GNEWS_API_KEY` | Yes (for real news) | API key from [GNews](https://gnews.io/register). Free tier: 100 requests/day. |

- **Discover page** uses `/api/discover/news?topic=...` which calls GNews **top-headlines** by category (general, technology, business, sports, entertainment, science, health, etc.).
- **Status:** `GET /api/discover/status` returns `{ configured: boolean }` so the UI can show "Add GNEWS_API_KEY" only when the key is not set; other errors (e.g. invalid key) show a different message.
- **Test:** `GET /api/discover/test` validates the API key and provides diagnostic information.
- Without `GNEWS_API_KEY`, the Discover page returns a 503 and the UI shows a message asking you to set the key.
- **Important:** After adding/changing `GNEWS_API_KEY` in `.env.local`, restart your Next.js server for changes to take effect.

See [Troubleshooting Guide](./discover-troubleshooting.md) for common issues.

## Finance

| Variable | Required | Description |
|----------|----------|-------------|
| (none) | No | Indices and watchlist use **Yahoo Finance** (via `yahoo-finance2`) and **CoinGecko** (no key). |

- **Indices** (`/api/finance/indices`): NIFTY 50, S&P BSE Sensex, Nifty Bank Index (Yahoo), Bitcoin (CoinGecko). No API key needed.
- **Watchlist** (`/api/finance/watchlist`): Default Indian stocks (e.g. INFY.NS, RELIANCE.NS) via Yahoo Finance. No API key needed.
- **Market summary** (`/api/finance/market-summary`): Finance-related headlines from GNews **search**. Uses the same `GNEWS_API_KEY`. If not set, returns an empty list (no error).

## Caching / Freshness

- Discover news: `revalidate: 300` (5 minutes).
- Market summary: `revalidate: 600` (10 minutes).
- Indices and watchlist: no explicit cache (Yahoo/CoinGecko responses are not cached long; you can add `revalidate` in the route if needed).

## Summary

- Set **`GNEWS_API_KEY`** for:
  - Real news on the **Discover** page.
  - **Market summary** headlines on the **Finance** page.
- **Finance indices and watchlist** work without any extra keys (Yahoo Finance + CoinGecko).
