<div align="center">
  <br />
  <img src="public/readme/hero.webp" alt="Signalist" />
  <br />

  <img src="https://img.shields.io/badge/-Next.js-black?style=for-the-badge&logoColor=white&logo=next.js&color=black"/>
  <img src="https://img.shields.io/badge/-TypeScript-black?style=for-the-badge&logoColor=white&logo=typescript&color=3178C6"/>
  <img src="https://img.shields.io/badge/-TailwindCSS-black?style=for-the-badge&logoColor=white&logo=tailwindcss&color=38B2AC"/>
  <img src="https://img.shields.io/badge/-Vitest-black?style=for-the-badge&logoColor=white&logo=vitest&color=6E9F18"/>

  <h3>Signalist: a public market dashboard with a multi-timeframe trade planner</h3>
  <p>Stocks, ETFs, gold, forex and crypto. No sign-up, no database, no API key.</p>
</div>

## Contents

1. [Features](#features)
2. [Quick start](#quick-start)
3. [How the trade plan works](#how-the-trade-plan-works)
4. [Data sources](#data-sources)
5. [Project layout](#project-layout)
6. [Testing and research](#testing-and-research)
7. [Limitations](#limitations)

## Features

| Area | What you get |
| --- | --- |
| **Dashboard** | Interactive chart with Indices, Crypto, Forex and Commodities tabs, top stocks, your watchlist and live news. |
| **Search** | <kbd>Ctrl</kbd> + <kbd>K</kbd> finds stocks, ETFs, gold (`XAUUSD`), silver, oil, forex pairs and crypto. |
| **Stock pages** | Live price, key stats, a native price chart, the TradingView advanced chart with its full drawing toolbar (trend lines, Fibonacci, XABCD and other patterns, long/short position tools), technical analysis, profile and financials. |
| **Trade plan** | On 5m, 15m, 1H, 4H, 1D and 1W: when to enter, where the stop-loss and take-profit go, what to wait for next, and why. Refreshes every minute. |
| **Position size and risk** | Turns an entry and a stop into a position size that risks a fixed share of your account, with costs and warnings. |
| **Price alerts** | Set a target on any instrument and get a toast (and an optional browser notification) while the site is open. |
| **Watchlist** | Star instruments to follow them with live prices and news. |
| **News pause** | High-impact economic releases pause new entries from 30 minutes before to 60 minutes after. |

Your watchlist, alerts and risk settings live in your browser's `localStorage`. There are no accounts and no server-side storage.

## Quick start

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Optional: copy `.env.example` to `.env` and add a [Finnhub](https://finnhub.io) key if you prefer Finnhub for search and news. Nothing is required.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Run the unit tests (indicators, backtester, trade plan, risk, alerts) |
| `npm run lint` | Lint the code |

## How the trade plan works

Open any instrument, pick a timeframe, and the plan tells you what to do. Everything is computed from **closed candles only** and rebuilt on every refresh.

**One trend definition.** Up when the 21-EMA is above the 55-EMA and price is above a rising 200-EMA; down is the mirror image; anything else is *mixed*. The cards, the chart shading and the entry rules all use it.

**Entry.** A strong candle in the direction of the trend, right after a pullback to the 21-EMA, taken only when:

- ADX is at least 20 (the trend has strength), and
- volatility is at or above its 100-candle median (the market is moving).

**Exits.**

- **Stop-loss:** beyond the recent swing, clamped to 1 to 2.5 ATR.
- **Take-profit:** 2R (twice the distance to the stop), plus a time stop (60 candles on 4H).
- **Next entry:** until a trade is open, the page shows the exact close that would trigger the next one, a checklist of what is missing, and where the stop and target would sit.

The card also tells you how often earlier trades on that chart reached the target, warns when a recent high or low sits between your entry and the target, and shows the trend on the bigger timeframes.

**Evidence, stated plainly.** Tested on 66 instruments with next-open entries, realistic costs and an out-of-sample split, the rule returned about +0.15R per trade on **4H** with roughly 43% winners. On **1H** no rule beat trading costs, and the page says so. Treat it as a modest, unproven edge, not a forecast. Details are in [docs/indicator-validation.md](docs/indicator-validation.md).

API: `GET /api/signals?symbol=BTC-USD` (every timeframe) and `GET /api/signals?symbol=BTC-USD&tf=4h` (candles, trades and the full plan).

## Data sources

| Data | Source |
| --- | --- |
| Quotes, candles, search, news | Yahoo Finance public endpoints (no key) |
| Economic calendar | Fair Economy weekly JSON (no key, current week only) |
| Advanced chart, technical analysis, profile, financials | TradingView embedded widgets |
| Optional search and news | Finnhub, if `FINNHUB_API_KEY` is set |

Spot gold and silver are not on Yahoo, so `XAUUSD` and `XAGUSD` map to the front-month futures (`GC=F`, `SI=F`), which track spot closely.

## Project layout

| Path | What it holds |
| --- | --- |
| `app/(root)` | Dashboard, watchlist, alerts and stock pages |
| `app/api` | Chart, quotes, news and signals routes |
| `components` | UI, including `SignalsPanel`, `TradePlanCard`, `SignalChart` (canvas), `PositionSizer` and `PriceAlertCard` |
| `lib/market-data.ts` | Yahoo Finance quotes, candles, search and news |
| `lib/instruments.ts` | Gold, forex, commodity and crypto symbols and TradingView mappings |
| `lib/signals.ts` | Multi-timeframe analysis for the API |
| `lib/economic-calendar.ts` | High-impact events and the news pause |
| `lib/risk.ts`, `lib/alerts.ts` | Position sizing and alert rules |
| `lib/indicators` | Indicator maths, the trade-plan engine, the backtester and their tests |
| `scripts` | Research scripts that compare indicators and rules on real history |
| `docs` | Validation write-ups |

## Testing and research

```bash
npm test
npx vite-node scripts/validate-indicators.ts      # compare indicators on 66 instruments (train/test split)
npx vite-node scripts/compare-indicators.ts     # V2 vs V3 head-to-head on 12 symbols
npx vite-node scripts/intraday-research.ts        # candidate 1H/4H rules
npx vite-node scripts/intraday-research.ts robust # stability of the chosen 4H rule
npx vite-node scripts/support-resistance-research.ts # does support/resistance help? (commodities)
npx vite-node scripts/replay-plan.ts GC=F 2026-12-07T06:30:00Z # replay the plans as of a past moment and see what happened
```

`lib/indicators` also keeps the earlier research indicators for comparison: a TypeScript port of *Dominance Mapper V2* (`dominance-mapper.ts`) and *Institutional Dominance & Flow Engine V3* (`flow-engine.ts`). In the Pine source of V2, `ta.supertrend` returns `-1` for an uptrend while the script treats `stDirF > 0` as bullish; the port uses the intended meaning. V3's simulator opens a trade and manages it on the same candle, so every long is stopped out at its own low; the port reproduces this and offers a fixed mode. Neither is used by the site's trade plan.

## Limitations

- This is an educational tool, not financial advice. Nothing here is a prediction.
- Alerts only run while Signalist is open in a browser tab; there is no server to check them when it is closed.
- TradingView drawings made in the embedded chart are not saved between visits.
- Yahoo Finance data can be delayed or rate-limited, and forex has no real volume.
- 1H and shorter timeframes lost to trading costs in testing. Use them to time entries, not as signals on their own.
