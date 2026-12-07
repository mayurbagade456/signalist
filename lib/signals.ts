import { computeDominanceMapper } from './indicators/dominance-mapper';
import { buildTradePlan, dropFormingCandle, runPlanEngine, toChartTrades } from './indicators/plan-engine';
import type { ChartPayload, Confluence, TimeframeSignal } from './indicators/signal-types';
import type { TradePlan } from './indicators/plan-types';
import { TIMEFRAMES, type Timeframe } from './indicators/timeframes';
import { getHighImpactEvents, inBlackout, type EventRisk } from './economic-calendar';
import { getCandles } from './market-data';

// Needs enough history for the 24-bar ADX/DI warm-up plus the 200-EMA used by the plan engine
const MIN_BARS = 80;

export async function analyze(symbol: string, timeframe: Timeframe, events?: EventRisk[]) {
    const candles = await getCandles(symbol, timeframe);
    if (!candles || candles.length < MIN_BARS) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    const closed = dropFormingCandle(candles, timeframe, nowSec);
    const nearbyEvents = events ?? (await getHighImpactEvents(symbol));

    // Bias (SuperTrend + ADX) follows the live candle; the trade plan only uses closed candles
    const bias = computeDominanceMapper(candles);
    const engine = runPlanEngine(closed, timeframe);
    const plan = buildTradePlan({ timeframe, full: candles, closedCount: closed.length, engine, events: nearbyEvents, blackout: inBlackout(nearbyEvents) });

    const last = candles.length - 1;
    const adx = bias.adx[last];
    const signal: TimeframeSignal = {
        timeframe,
        bias: bias.state[last] === 1 ? 'bullish' : 'bearish',
        adx: Number.isNaN(adx) ? null : adx,
        trending: adx >= bias.params.adxThresh,
        lastClose: candles[last].c,
        asOf: candles[last].t,
        bars: candles.length,
        plan: { status: plan.status, side: plan.side, headline: plan.headline, unrealizedR: plan.unrealizedR },
        stats: engine.stats,
    };

    return { candles, closed, bias, engine, plan, signal };
}

export async function analyzeAllTimeframes(symbol: string): Promise<{ signals: TimeframeSignal[]; plans: Record<string, TradePlan> }> {
    const events = await getHighImpactEvents(symbol);
    const results = await Promise.all(TIMEFRAMES.map((tf) => analyze(symbol, tf.value, events)));
    const ok = results.flatMap((r) => (r ? [r] : []));

    return {
        signals: ok.map((r) => r.signal),
        plans: Object.fromEntries(ok.map((r) => [r.signal.timeframe, r.plan])),
    };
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

    const { candles, bias, engine, plan, signal } = analysis;
    const start = Math.max(0, candles.length - limit);
    const lastClosed = analysis.closed.length - 1;
    const fresh = engine.signals.find((s) => s.index === lastClosed);

    return {
        symbol,
        timeframe,
        candles: candles.slice(start),
        state: bias.state.slice(start),
        adx: bias.adx.slice(start),
        supertrend: bias.supertrend.slice(start),
        emaFast: engine.v4.emaFast.slice(start),
        emaTrend: engine.v4.emaTrend.slice(start),
        trades: toChartTrades(engine.trades)
            .filter((t) => (t.closeIndex ?? Infinity) >= start)
            .map((t) => ({ ...t, signalIndex: t.signalIndex - start, openIndex: t.openIndex - start, closeIndex: t.closeIndex === null ? null : t.closeIndex - start })),
        freshSignal: fresh && plan.status.startsWith('enter') ? { index: fresh.index - start, side: fresh.side } : null,
        plan,
        signal,
    };
}
