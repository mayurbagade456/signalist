import { buildTradePlan, dropFormingCandle, runPlanEngine, toChartTrades } from './indicators/plan-engine';
import type { ChartPayload, Confluence, TimeframeSignal } from './indicators/signal-types';
import type { TradePlan } from './indicators/plan-types';
import { TIMEFRAMES, type Timeframe } from './indicators/timeframes';
import { getHighImpactEvents, inBlackout, type EventRisk } from './economic-calendar';
import { getCandles } from './market-data';

// Needs enough history for the 200-EMA and the 100-candle volatility rank used by the plan engine
const MIN_BARS = 80;

export async function analyze(symbol: string, timeframe: Timeframe, events?: EventRisk[]) {
    const candles = await getCandles(symbol, timeframe);
    if (!candles || candles.length < MIN_BARS) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    const closed = dropFormingCandle(candles, timeframe, nowSec);
    const nearbyEvents = events ?? (await getHighImpactEvents(symbol));

    const engine = runPlanEngine(closed, timeframe);
    const plan = buildTradePlan({ timeframe, full: candles, closedCount: closed.length, engine, events: nearbyEvents, blackout: inBlackout(nearbyEvents) });

    const last = closed.length - 1;
    const adx = engine.v4.adx[last];
    const signal: TimeframeSignal = {
        timeframe,
        trend: engine.trend[last] ?? 0,
        adx: Number.isNaN(adx) ? null : adx,
        trending: adx >= engine.v4.params.adxMin,
        lastClose: candles[candles.length - 1].c,
        asOf: candles[candles.length - 1].t,
        bars: candles.length,
        plan: { status: plan.status, side: plan.side, headline: plan.headline, unrealizedR: plan.unrealizedR },
        stats: engine.stats,
    };

    return { candles, closed, engine, plan, signal };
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
    const up = signals.filter((s) => s.trend === 1).length;
    const down = signals.filter((s) => s.trend === -1).length;
    const mixed = signals.length - up - down;
    const decided = up + down;
    const share = decided ? up / decided : 0.5;

    let label = 'Mixed trends';
    if (decided >= 3) {
        if (share >= 0.8) label = 'Strong up trend';
        else if (share >= 0.6) label = 'Leaning up';
        else if (share <= 0.2) label = 'Strong down trend';
        else if (share <= 0.4) label = 'Leaning down';
    }

    return { up, down, mixed, total: signals.length, label };
}

export async function getChartPayload(symbol: string, timeframe: Timeframe, limit = 160): Promise<ChartPayload | null> {
    const analysis = await analyze(symbol, timeframe);
    if (!analysis) return null;

    const { candles, closed, engine, plan, signal } = analysis;
    const start = Math.max(0, candles.length - limit);
    const lastClosed = closed.length - 1;
    const fresh = engine.signals.find((s) => s.index === lastClosed);

    // Indicator arrays cover closed candles only; the forming candle inherits the last closed trend
    const trend = [...engine.trend];
    while (trend.length < candles.length) trend.push(trend[trend.length - 1] ?? 0);

    return {
        symbol,
        timeframe,
        candles: candles.slice(start),
        trend: trend.slice(start),
        adx: engine.v4.adx.slice(start),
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
