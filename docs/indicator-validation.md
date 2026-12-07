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

## Round 2: intraday research (1H and 4H)

Reproduce with `npx vite-node scripts/intraday-research.ts` and `... intraday-research.ts robust`.

Candidate rules came from a literature and practitioner review (higher-timeframe agreement, session filters,
volatility regime, squeeze/Donchian breakouts, RSI(2) pullbacks, event blackouts). Costs here are per side:
stocks 3 bps, ETFs 2, commodities 3, forex 1, crypto 6. Plans were chosen on the training 60 %; results are the last 40 %.

| Candidate (out of sample) | 4H avg R (t) | 1H avg R (t) |
| --- | --- | --- |
| Random entries with the trend (null) | +0.062 (1.0) | -0.018 (-0.5) |
| V4 trend pullback | +0.056 (0.8) | -0.057 (-1.3) |
| V4 + daily trend agrees | +0.019 (0.3) | -0.116 (-2.4) |
| V4 + liquid session | +0.058 (0.8) | -0.047 (-1.0) |
| Donchian-20 breakout + daily trend | -0.062 (-0.8) | -0.109 (-3.0) |
| Squeeze breakout + daily trend | -0.138 (-2.0) | -0.075 (-1.4) |
| RSI(2) pullback + daily trend | -0.113 (-2.5) | -0.089 (-3.5) |
| **V4 + volatility expanding (ATR rank >= 50 %)** | **+0.173 (2.2)** | -0.055 (-1.1) |

What survived: **V4 when ATR is at or above its 100-candle median, 2R target, on 4H.** It is the rule behind the trade plan.

Robustness of that rule on 4H (not selected on the test period, but found after about 15 variants were tried, so treat
the t-statistic as optimistic):

- Positive in both halves for every threshold from rank 0.3 to 0.7 and for 1.5R, 2R and trailing exits (test avg R 0.10 to 0.21).
- Positive in all five time slices of the history (0.11 to 0.27 R).
- Positive in every asset class (stocks +0.06, forex +0.09, commodities +0.22, crypto +0.29, ETFs +0.40 R); only crypto and
  ETFs are individually significant.
- Still +0.12 R (t 2.2) with three times the costs.

What did not work: daily-trend agreement (it made 1H worse), session filters (no change), squeeze and Donchian breakouts,
RSI(2) pullbacks, and every 1H variant. 1H trading loses to costs in all cases.

Economic-event blackouts cannot be back-tested (no free historical calendar), so they are a risk-control rule only.

Expect roughly +0.1 to +0.2 R per trade, about 43 % winners, with long losing streaks. That is not a high-accuracy system.

## Round 3: support and resistance (commodities first)

Reproduce with `npx vite-node scripts/support-resistance-research.ts`. Levels are confirmed swing pivots (5 candles each
side, last 120 candles, used only once confirmed), so there is no lookahead. Eight commodities (gold, silver, platinum,
copper, crude, gas, corn, soybeans) plus 14 other instruments for context; older 60 % of each history vs newer 40 %;
3 bps per side; 2R target unless the variant changes it. "Newer" average R after costs:

| Variant | 4H commodities | 4H all | 1H commodities | 1H all | 1D commodities |
| --- | --- | --- | --- | --- | --- |
| Random with trend (null) | +0.150 | -0.064 | +0.048 | -0.074 | +0.280 |
| A. Plan engine (baseline) | +0.019 | +0.165 | -0.016 | -0.131 | +0.002 |
| B. Skip when a level blocks 2R | +0.032 | +0.209 | -0.081 | -0.122 | +0.075 |
| C. Take profit just before the level | +0.101 | +0.233 | -0.018 | -0.123 | +0.079 |
| D. Stop behind the level | -0.067 | +0.072 | -0.011 | -0.137 | +0.190 |
| E. Enter only near a level | +0.287 (n=16) | +0.279 (n=25) | +0.352 (n=47) | -0.064 | n=4 |
| F. Avoid round numbers ahead | -0.083 (n=14) | +0.110 | -0.153 | -0.260 | n=5 |
| G. Bounce off support (standalone) | +0.127 | +0.015 | -0.012 | -0.148 | -0.068 |
| H. Break of a level (standalone) | -0.037 | -0.051 | -0.111 | -0.154 | +0.045 |

Findings:

- **Nothing improved results reliably.** Almost every |t| is below 2, sample sizes on commodities are tens of trades, and
  the ranking of variants flips between 4H, 1H and daily.
- Variants B and its control (trade only when a level *does* block 2R) both look fine on 4H, which is what noise looks
  like. The "obvious" filter did not beat its opposite.
- The only mild, consistent-looking idea is **C (target just before the nearest level)**: +0.07R over the baseline on 4H
  across all instruments (t 2.1 on 156 trades) but no change on 1H or daily. Worth watching, not worth shipping.
- Entering near a level (E) has the best raw averages but only 13 to 47 trades.
- The baseline itself decays on commodities (4H: +0.16R older, +0.02R newer), and random entries with the trend scored
  +0.15R there in the newer period: the recent strong gold/silver trend lifts everything. Results on a handful of
  commodities mostly reflect that period, not the rule.
- Round numbers did not help (F is negative on 1H and 4H commodities).

Conclusion: support and resistance stays as a stop placement idea and as the existing CAUTION warning. No new rule was
added to the site.