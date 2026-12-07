import { computeDominanceMapper } from './indicators/dominance-mapper';
import type { Candle, DominanceResult } from './indicators/types';
import type { ChartPayload, Confluence, TimeframeSignal } from './indicators/signal-types';
import { TIMEFRAMES, type Timeframe } from './indicators/timeframes';
import { getCandles } from './market-data';

export function summarizeSignal(timeframe: Timeframe, candles: Candle[], result: DominanceResult): TimeframeSignal {
    const last = candles.length - 1;
    const markers = result.markers.filter((m) => m.kind === 'UP' || m.kind === 'DOWN');
    const lastMarker = markers[markers.length - 1];
    const adx = result.adx[last];
    const trade = result.openTrade;

    return {
        timeframe,
        bias: result.state[last] === 1 ? 'bullish' : 'bearish',
        adx: Number.isNaN(adx) ? null : adx,
        trending: adx >= result.params.adxThresh,
        lastClose: candles[last].c,
        asOf: candles[last].t,
        lastMarker: lastMarker ? { kind: lastMarker.kind, barsAgo: last - lastMarker.index } : null,
        trade: trade
            ? {
                  side: trade.side === 1 ? 'long' : 'short',
                  isReversal: trade.isReversal,
                  entry: trade.entry,
                  sl: trade.sl,
                  tp: trade.tp,
                  beMoved: trade.beMoved,
                  barsOpen: last - trade.openIndex,
              }
            : null,
        target: result.target.now,
        stats: result.stats,
        bars: candles.length,
    };
}

// Needs enough history for the 24-bar ADX/DI warm-up plus a 50-bar EMA
const MIN_BARS = 80;

export async function analyze(symbol: string, timeframe: Timeframe) {
    const candles = await getCandles(symbol, timeframe);
    if (!candles || candles.length < MIN_BARS) return null;

    const result = computeDominanceMapper(candles);
    return { candles, result, signal: summarizeSignal(timeframe, candles, result) };
}

export async function analyzeAllTimeframes(symbol: string): Promise<TimeframeSignal[]> {
    const results = await Promise.all(TIMEFRAMES.map((tf) => analyze(symbol, tf.value)));
    return results.flatMap((r) => (r ? [r.signal] : []));
}

export function confluence(signals: TimeframeSignal[]): Confluence {
    const bullish = signals.filter((s) => s.bias === 'bullish').length;
    const bearish = signals.length - bullish;
    const share = signals.length ? bullish / signals.length : 0.5;

    let label = 'Mixed';
    if (share >= 0.8) label = 'Strongly bullish';
    else if (share >= 0.6) label = 'Leaning bullish';
    else if (share <= 0.2) label = 'Strongly bearish';
    else if (share <= 0.4) label = 'Leaning bearish';

    return { bullish, bearish, total: signals.length, label };
}

export async function getChartPayload(symbol: string, timeframe: Timeframe, limit = 160): Promise<ChartPayload | null> {
    const analysis = await analyze(symbol, timeframe);
    if (!analysis) return null;

    const { candles, result, signal } = analysis;
    const start = Math.max(0, candles.length - limit);

    return {
        symbol,
        timeframe,
        candles: candles.slice(start),
        state: result.state.slice(start),
        adx: result.adx.slice(start),
        supertrend: result.supertrend.slice(start),
        pullEma: result.pullEma.slice(start),
        markers: result.markers.filter((m) => m.index >= start).map((m) => ({ ...m, index: m.index - start })),
        trades: result.trades
            .filter((t) => (t.closeIndex ?? Infinity) >= start)
            .map((t) => ({ ...t, openIndex: t.openIndex - start, closeIndex: t.closeIndex === null ? null : t.closeIndex - start })),
        target: result.target,
        signal,
    };
}
