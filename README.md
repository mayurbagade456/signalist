<div align="center">
  <br />
  <img src="public/readme/hero.webp" alt="Signalist" />
  <br />

  <img src="https://img.shields.io/badge/-Next.js-black?style=for-the-badge&logoColor=white&logo=next.js&color=black"/>
  <img src="https://img.shields.io/badge/-TypeScript-black?style=for-the-badge&logoColor=white&logo=typescript&color=3178C6"/>
  <img src="https://img.shields.io/badge/-TailwindCSS-black?style=for-the-badge&logoColor=white&logo=tailwindcss&color=38B2AC"/>
  <img src="https://img.shields.io/badge/-Vitest-black?style=for-the-badge&logoColor=white&logo=vitest&color=6E9F18"/>

  <h3>Signalist — a public stock market dashboard with a multi-timeframe signal engine</h3>
</div>

## Features

- **Market dashboard** – interactive chart for indices, crypto, forex and commodities, top stocks and live news.
- **Search** – press <kbd>Ctrl</kbd> + <kbd>K</kbd> to find any stock or ETF.
- **Stock pages** – live price, native chart, key stats, a TradingView advanced chart with the full drawing toolbar (trend lines, Fibonacci, XABCD and other patterns, long/short position tools) and TradingView technical analysis, profile and financials.
- **Signal Engine & trade plan** - trend bias on 5m, 15m, 1H, 4H, 1D and 1W, plus a plain-language plan that refreshes every minute: when to enter, where the stop-loss and take-profit go, and what to wait for next. High-impact news releases pause new entries.
- **Watchlist** – star stocks to follow them. The list lives in your browser (`localStorage`), so there are no accounts.
- **Price alerts** - set a target on any instrument; it is checked every minute while Signalist is open and shows a toast and an optional browser notification (stored in your browser).
- **Position size and risk** - turns an entry and stop into a position size that risks a fixed share of your account, with costs and warnings.

No sign-up, database or API key is needed: market data comes from Yahoo Finance's public endpoints. Add a
[Finnhub](https://finnhub.io) key if you prefer Finnhub for search and news.

## Signal Engine

Two layers, both in lib/indicators:

1. **Trend bias** - a port of the **Dominance Mapper V2** SuperTrend + ADX state (bullish / bearish, trending / ranging).
2. **Trade plan** (`plan-engine.ts`) - the part that tells you what to do:
   - **Entry:** a strong candle in the direction of the trend right after a pullback to the 21-EMA (trend = 21-EMA vs
     55-EMA, price vs rising/falling 200-EMA, ADX ≥ 20), taken only when volatility is at or above its 100-candle median.
   - **Stop-loss:** beyond the recent swing, clamped to 1-2.5 ATR.
   - **Take-profit:** 2R, plus a time stop (60 candles on 4H).
   - **Next entry:** until a trade is open the page shows the exact close that would trigger the next one, a checklist of
     what is still missing, and where the stop and target would sit.
   - **News:** free high-impact releases (Fair Economy calendar) pause new entries from 30 minutes before to 60 after.

Plans use closed candles only and are rebuilt on every refresh (GET /api/signals?symbol=BTC-USD&tf=4h).

**Evidence.** See [docs/indicator-validation.md](docs/indicator-validation.md): on 4H the plan engine returned about
+0.15R per trade after costs out of sample and stayed positive across time slices, asset classes and 3x costs. On 1H no
rule beat costs, so the page says so. This is a modest, unproven edge, not a forecast or financial advice.

> **Note on the original script:** 	a.supertrend returns `-1` for an uptrend, but the Pine code treats `stDirF > 0` as
> bullish. The port uses the intended meaning (uptrend = bullish).
## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Optionally copy `.env.example` to `.env` to add a Finnhub key.

```bash
npm test      # indicator and trade-simulation tests
npm run lint
```

## Project layout

| Path | What it holds |
| --- | --- |
| `app/(root)` | Dashboard, watchlist and stock pages |
| `app/api` | Chart, quotes, news and signals routes |
| `lib/market-data.ts` | Yahoo Finance quotes, candles, search and news |
| `lib/indicators` | Indicator math, bias engine, trade-plan engine, backtester and tests |
| `lib/signals.ts` | Multi-timeframe analysis and confluence |
| `components` | UI, including `SignalChart` (canvas) and `SignalsPanel` |
