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
- **Stock pages** – live price, native chart, key stats and TradingView technical analysis, profile and financials.
- **Signal Engine** – buy/sell bias on 5m, 15m, 1H, 4H, 1D and 1W with an overall confluence label, plus entry, stop and
  target for the current setup and a backtest of the rules on the loaded history.
- **Watchlist** – star stocks to follow them. The list lives in your browser (`localStorage`), so there are no accounts.
- **Price alerts** - set a target on any instrument; it is checked every minute while Signalist is open and shows a toast and an optional browser notification (stored in your browser).
- **Position size and risk** - turns an entry and stop into a position size that risks a fixed share of your account, with costs and warnings.

No sign-up, database or API key is needed: market data comes from Yahoo Finance's public endpoints. Add a
[Finnhub](https://finnhub.io) key if you prefer Finnhub for search and news.

## Signal Engine

The engine is a TypeScript port of the **Dominance Mapper V2** TradingView indicator (`lib/indicators`):

1. **Bias** – SuperTrend direction, locked to the previous value while ADX is below the threshold (ranging market).
2. **UP / DOWN labels** – in the direction of the bias, a close crossing the EMA-50 (pullback mode) or a bias flip.
3. **DOM candles** – large-bodied candles (body ≥ 85 % of range, range ≥ 1.5 × ATR) that break the last signal candle.
4. **Trade plan** – entry at the DOM close, stop at the DOM extreme, target one DOM length beyond, stop to break-even
   after 0.35 × DOM length, and a single 1:1 reversal after a stop-out.

The rules are deterministic, not a prediction or financial advice. Backtests use idealised fills at the plan levels and
ignore fees and slippage.

> **Note on the original script:** `ta.supertrend` returns `-1` for an uptrend, but the Pine code treats `stDirF > 0` as
> bullish. The port uses the intended meaning (uptrend = bullish). If you want the original behaviour, flip the sign in
> `computeDominanceMapper`.
>
> Not ported: the optional 4H EMA alignment filter (`useHTF`), which is off by default.

API: `GET /api/signals?symbol=AAPL` (all timeframes) and `GET /api/signals?symbol=AAPL&tf=1h` (candles, markers, trades).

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
| `lib/indicators` | Indicator math, the Dominance Mapper port and its tests |
| `lib/signals.ts` | Multi-timeframe analysis and confluence |
| `components` | UI, including `SignalChart` (canvas) and `SignalsPanel` |
