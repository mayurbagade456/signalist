# Indicator validation

How the three signal sets were compared, and what the numbers say.
Reproduce with `npx vite-node scripts/validate-indicators.ts 1d 4h 1h`.

## Method

- **Universe:** 66 instruments - 39 large-cap stocks, 11 ETFs, 5 commodities, 6 forex pairs, 5 crypto. Daily (10y),
  4H and 1H (2y) candles from Yahoo Finance. Survivorship bias applies: the stocks are today's large caps.
- **Execution (identical for every system):** signal on bar *i* is entered at the open of bar *i + 1*; intrabar
  high/low exits, stop checked before target within a bar, gaps fill at the open, 5 bps per side, one trade at a time.
- **Train / test:** the first 60 % of each instrument's history selects V4's settings; the last 40 % is never used for
  choices and is what the tables below report.
- **Null test:** random entries in the direction of the 200-EMA with the same ATR stop. A signal set that cannot beat
  this adds nothing beyond "trade with the trend".
- **Systems:** V2 = Dominance Mapper V2 candles, V3 = Flow Engine V3 candles (entry-bar bug fixed), V4 = trend pullback
  momentum (`lib/indicators/trend-pullback.ts`). Stats are average R per trade after costs; `t` is avgR / standard error.

## Out-of-sample results (same 1.5R target for all)

| Timeframe | Random with trend | V2 | V3 | V4 default |
| --- | --- | --- | --- | --- |
| Daily | -0.028 R (t -1.1) | +0.092 (t 1.0) | +0.057 (t 0.9) | -0.015 (t -0.3) |
| 4H | -0.099 R (t -3.6) | -0.141 (t -1.4) | -0.108 (t -1.7) | +0.004 (t 0.1) |
| 1H | -0.168 R (t -10.3) | -0.150 (t -3.1) | -0.196 (t -5.9) | -0.187 (t -5.2) |

V4 with settings chosen on the training period: daily +0.084 R (t 0.7), 4H +0.050 R, 1H -0.160 R.

## Takeaways

1. **No signal set shows a statistically significant edge after costs** on unseen data (a |t| of about 2 or more would
   be the minimum to take seriously).
2. **Training results do not carry over.** V4's tuned daily setting scored +0.31 R in training and +0.08 R in testing;
   the earlier "promising" V3 daily result shrank to +0.06 R once entries moved to the next open.
3. **Costs dominate short timeframes.** On 1H even random entries lose about 0.17 R per trade, because a 1.8 ATR stop is
   only a few tens of basis points. The 5 bps assumption is pessimistic for forex and liquid ETFs.
4. **V4's filters help on 4H** (about break-even while random entries and the dominance candles lose), but not enough to
   claim an edge.

Treat the Signal Engine as a rules-based trend and momentum dashboard, not a forecast.
