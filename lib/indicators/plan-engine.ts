import { runBacktest, summarizeBacktest, type BtPlan, type BtSignal, type BtTrade } from './backtest';
import { percentRank } from './intraday-filters';
import { computeTrendPullback, DEFAULT_V4, type TrendPullbackResult } from './trend-pullback';
import type { Candle } from './types';
import type { Timeframe } from './timeframes';
import type { ChartTrade, EventRiskInfo, PlanCheck, PlanStats, PlanValidation, TradePlan } from './plan-types';

// The "Plan engine" = V4 trend-pullback-momentum entries, taken only when volatility is at or above its
// 100-bar median (ATR rank >= 50 %), with a 2R target and an ATR/swing stop. On 4H this was the only
// rule that stayed positive in older data, newer data, every asset class and with 3x costs.
export const PLAN_SETTINGS = { minAtrRank: 0.5, atrRankLookback: 100, targetR: 2, costBps: 3 } as const;

const MAX_BARS: Record<Timeframe, number> = { '5m': 60, '15m': 60, '1h': 72, '4h': 60, '1d': 60, '1wk': 40 };
const PERIOD_SECONDS: Record<Timeframe, number> = { '5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '1d': 86400, '1wk': 604800 };
const TF_NAME: Record<Timeframe, string> = { '5m': '5-minute', '15m': '15-minute', '1h': '1-hour', '4h': '4-hour', '1d': 'daily', '1wk': 'weekly' };

export const VALIDATION: Record<Timeframe, PlanValidation> = {
    '4h': {
        level: 'tested',
        text: 'Tested on 66 instruments over 2 years: about +0.15R per trade after costs, roughly 43% of trades win. A modest edge that held in older and newer data. It is not a guarantee.',
    },
    '1h': {
        level: 'none',
        text: 'No edge found on 1H in testing: costs eat the small moves. Use 1H only to fine-tune the entry of a 4H setup.',
    },
    '5m': { level: 'none', text: 'Very short timeframes lose to costs in testing. Treat this as a rough guide only.' },
    '15m': { level: 'none', text: 'Very short timeframes lose to costs in testing. Treat this as a rough guide only.' },
    '1d': { level: 'untested', text: 'Not tested on this timeframe. Treat it as a guide, not a signal.' },
    '1wk': { level: 'untested', text: 'Not tested on this timeframe. Treat it as a guide, not a signal.' },
};

// The newest candle is still forming; plans are built from closed candles only.
export function dropFormingCandle(candles: Candle[], timeframe: Timeframe, nowSec: number): Candle[] {
    const last = candles[candles.length - 1];
    return last && last.t + PERIOD_SECONDS[timeframe] > nowSec ? candles.slice(0, -1) : candles;
}

export type PlanEngineResult = {
    v4: TrendPullbackResult;
    atrRank: number[];
    signals: BtSignal[];
    trades: BtTrade[];
    stats: PlanStats;
};

export function runPlanEngine(closed: Candle[], timeframe: Timeframe): PlanEngineResult {
    const v4 = computeTrendPullback(closed);
    const atrRank = closed.map((_, i) => percentRank(v4.atr, i, PLAN_SETTINGS.atrRankLookback));
    const signals = v4.signals.filter((s) => atrRank[s.index] >= PLAN_SETTINGS.minAtrRank);

    const plan: BtPlan = { rr: PLAN_SETTINGS.targetR, beAtR: null, trail: null, maxBars: MAX_BARS[timeframe], costBps: PLAN_SETTINGS.costBps };
    const trades = runBacktest(closed, signals, plan, v4.atr, true);

    const finished = trades.filter((t) => t.reason !== 'open');
    const summary = summarizeBacktest(finished.map((t) => t.r));
    return { v4, atrRank, signals, trades, stats: { trades: summary.n, winRate: summary.winRate, avgR: summary.avgR, totalR: summary.sumR } };
}

export const toChartTrades = (trades: BtTrade[]): ChartTrade[] =>
    trades.map((t) => ({
        side: t.side,
        signalIndex: t.signalIndex,
        openIndex: t.openIndex,
        closeIndex: t.reason === 'open' ? null : t.closeIndex,
        entry: t.entry,
        stop: t.stop,
        tp: t.tp,
        outcome: t.reason,
        r: t.reason === 'open' ? null : t.r,
    }));

const price = (p: number) => p.toLocaleString('en-US', { maximumFractionDigits: p >= 100 ? 2 : p >= 10 ? 3 : 5 });
const pctDist = (a: number, b: number) => `${((Math.abs(a - b) / a) * 100).toFixed(2)}%`;
const word = (side: 'long' | 'short') => (side === 'long' ? 'BUY' : 'SELL');

type PlanInput = {
    timeframe: Timeframe;
    full: Candle[]; // including the forming candle
    closedCount: number;
    engine: PlanEngineResult;
    events: EventRiskInfo[];
    blackout: boolean;
};

export function buildTradePlan({ timeframe, full, closedCount, engine, events, blackout }: PlanInput): TradePlan {
    const { v4, atrRank, signals, trades } = engine;
    const closed = full.slice(0, closedCount);
    const i = closedCount - 1;
    const bar = closed[i];
    const now = full[full.length - 1].c;
    const tfName = TF_NAME[timeframe];
    const maxBars = MAX_BARS[timeframe];
    const rr = PLAN_SETTINGS.targetR;

    const base = { timeframe, rr, events, eventBlackout: blackout, validation: VALIDATION[timeframe] };
    if (i < 0 || !v4 || Number.isNaN(v4.emaTrend[i])) {
        return { ...base, status: 'no-trade', side: null, headline: 'Not enough history yet', entry: null, stop: null, target: null, trigger: null, signalBarsAgo: null, barsLeft: null, unrealizedR: null, steps: ['Not enough candles to compute the plan for this timeframe.'], checks: [] };
    }

    // --- Is a trend in place, and which conditions are still missing? ---
    const upTrend = v4.emaFast[i] > v4.emaSlow[i] && bar.c > v4.emaTrend[i] && v4.emaTrend[i] > v4.emaTrend[i - 10];
    const downTrend = v4.emaFast[i] < v4.emaSlow[i] && bar.c < v4.emaTrend[i] && v4.emaTrend[i] < v4.emaTrend[i - 10];
    const trendSide: 'long' | 'short' | null = upTrend ? 'long' : downTrend ? 'short' : null;

    let pulledBack = false;
    for (let k = 1; k <= DEFAULT_V4.pullbackBars && i - k >= 0; k++) {
        const q = closed[i - k];
        if (trendSide === 'long' && q.l <= v4.emaFast[i - k]) pulledBack = true;
        if (trendSide === 'short' && q.h >= v4.emaFast[i - k]) pulledBack = true;
    }

    const adxOk = v4.adx[i] >= DEFAULT_V4.adxMin;
    const volOk = atrRank[i] >= PLAN_SETTINGS.minAtrRank;
    const fresh = signals.find((s) => s.index === i) ?? null;
    const open = trades.find((t) => t.reason === 'open') ?? null;

    const checks: PlanCheck[] = [
        {
            label: 'Clear trend',
            ok: trendSide !== null,
            detail: trendSide ? `21-EMA ${trendSide === 'long' ? 'above' : 'below'} 55-EMA and price on the ${trendSide === 'long' ? 'upper' : 'lower'} side of the 200-EMA` : 'EMAs are mixed, so there is no trend to trade with',
        },
        { label: 'Trend strength', ok: adxOk, detail: `ADX ${v4.adx[i].toFixed(0)} (needs ${DEFAULT_V4.adxMin}+)` },
        { label: 'Pullback to the 21-EMA', ok: pulledBack, detail: pulledBack ? 'price tagged the 21-EMA within the last 8 candles' : `no touch of the 21-EMA (~${price(v4.emaFast[i])}) in the last 8 candles` },
        { label: 'Volatility is expanding', ok: volOk, detail: `ATR is at the ${(atrRank[i] * 100).toFixed(0)}th percentile of the last 100 candles (needs 50+)` },
        { label: 'Trigger candle', ok: fresh !== null, detail: fresh ? 'the last closed candle is a strong signal candle' : 'no strong candle closing beyond the previous candle yet' },
        { label: 'No major news', ok: !blackout, detail: blackout ? 'a high-impact release is within the no-trade window' : events.length ? 'a release is coming, see the note' : 'no high-impact release nearby' },
    ];

    const eventNote = events.length
        ? `News: ${events[0].title} (${events[0].currency}) ${events[0].minutesAway >= 0 ? `in ${events[0].minutesAway} min` : `${-events[0].minutesAway} min ago`}. Do not open new trades from 30 min before to 60 min after high-impact releases.`
        : null;

    // --- 1) a trade from an earlier signal is still running ---
    if (open) {
        const side: 'long' | 'short' = open.side === 1 ? 'long' : 'short';
        const barsOpen = open.closeIndex - open.openIndex + 1;
        const left = Math.max(0, maxBars - barsOpen);
        const unrealized = (open.side * (now - open.entry)) / open.risk;
        const chaseLimit = open.entry + open.side * 0.5 * open.risk;
        const steps = [
            `If you took this trade: stay in. Entry ${price(open.entry)}, stop-loss ${price(open.stop)}, take-profit ${price(open.tp as number)}. Price now ${price(now)} (${unrealized >= 0 ? '+' : ''}${unrealized.toFixed(2)}R).`,
            `STOP-LOSS ${price(open.stop)}: ${pctDist(open.entry, open.stop)} ${side === 'long' ? 'below' : 'above'} the entry. Never move it further away.`,
            `TAKE-PROFIT ${price(open.tp as number)}: twice the distance to the stop.`,
            `Time stop: if neither level is hit within ${left} more ${tfName} candles, close at market.`,
            `Not in yet? Only enter while price is still ${side === 'long' ? 'at or below' : 'at or above'} ${price(chaseLimit)} (within half the risk of the entry). Beyond that, skip it.`,
            `NEXT ENTRY: the engine takes one trade at a time. After this one closes, wait for a pullback to the 21-EMA (~${price(v4.emaFast[i])}) and a new signal candle.`,
        ];
        if (eventNote) steps.push(eventNote);
        return { ...base, status: open.side === 1 ? 'open-long' : 'open-short', side, headline: `${side === 'long' ? 'LONG' : 'SHORT'} trade running (${unrealized >= 0 ? '+' : ''}${unrealized.toFixed(1)}R)`, entry: open.entry, stop: open.stop, target: open.tp, trigger: null, signalBarsAgo: i - open.signalIndex, barsLeft: left, unrealizedR: unrealized, steps, checks };
    }

    // --- 2) the last closed candle just gave a signal ---
    if (fresh) {
        const side: 'long' | 'short' = fresh.side === 1 ? 'long' : 'short';
        const risk = fresh.side * (now - fresh.stop);
        if (risk > 0 && !blackout) {
            const target = now + fresh.side * rr * risk;
            const steps = [
                `ENTER ${side === 'long' ? 'LONG' : 'SHORT'} NOW: the last closed ${tfName} candle is a signal. Enter at market (about ${price(now)}) or at the next candle's open.`,
                `STOP-LOSS ${price(fresh.stop)}: ${pctDist(now, fresh.stop)} ${side === 'long' ? 'below' : 'above'} your entry, beyond the recent swing. Place it right after you enter.`,
                `TAKE-PROFIT ${price(target)}: twice the distance to the stop (${rr}R). Place it as a limit order.`,
                `Time stop: if neither level is hit within ${maxBars} ${tfName} candles, close at market.`,
                `Size it so the stop loses at most 1% of your account (use the calculator below).`,
                `NEXT ENTRY: after this trade closes, wait for a new pullback to the 21-EMA (~${price(v4.emaFast[i])}) and another signal candle.`,
            ];
            if (eventNote) steps.push(eventNote);
            return { ...base, status: side === 'long' ? 'enter-long' : 'enter-short', side, headline: `${word(side)} setup: enter now`, entry: now, stop: fresh.stop, target, trigger: null, signalBarsAgo: 0, barsLeft: maxBars, unrealizedR: 0, steps, checks };
        }
    }

    // --- 3) nothing active: say what to wait for ---
    if (!trendSide) {
        return { ...base, status: 'no-trade', side: null, headline: 'No trade: no clear trend', entry: null, stop: null, target: null, trigger: null, signalBarsAgo: null, barsLeft: null, unrealizedR: null, checks, steps: ['NO ENTRY: the engine only trades pullbacks inside a clear trend, and the trend is mixed right now.', `Check again after the next ${tfName} candle closes.`, ...(eventNote ? [eventNote] : [])] };
    }

    const long = trendSide === 'long';
    const trigger = long ? bar.h : bar.l;
    const swing = long ? Math.min(...closed.slice(-4).map((c) => c.l)) : Math.max(...closed.slice(-4).map((c) => c.h));
    const atr = v4.atr[i];
    const dist = Math.min(DEFAULT_V4.maxStopAtr * atr, Math.max(DEFAULT_V4.minStopAtr * atr, Math.abs(trigger - swing) + 0.1 * atr));
    const stop = long ? trigger - dist : trigger + dist;
    const target = long ? trigger + rr * dist : trigger - rr * dist;
    const missing = checks.filter((c) => !c.ok && c.label !== 'Trigger candle').map((c) => c.label[0].toLowerCase() + c.label.slice(1));

    const steps = [
        missing.length ? `NO ENTRY YET. Still missing: ${missing.join(', ')}.` : 'SETUP IS READY. Only the trigger candle is missing.',
        `NEXT ENTRY (${long ? 'BUY' : 'SELL'}): wait for a ${tfName} candle to close ${long ? 'above' : 'below'} ${price(trigger)} with a strong ${long ? 'green' : 'red'} body, then enter at the next candle's open.`,
        `STOP-LOSS would sit near ${price(stop)} (${pctDist(trigger, stop)} ${long ? 'below' : 'above'} the entry), beyond the recent swing.`,
        `TAKE-PROFIT would be near ${price(target)} (twice the distance to the stop).`,
        'Do nothing until that candle closes. Entering early is the most common way to lose to this plan.',
    ];
    if (eventNote) steps.push(eventNote);

    return { ...base, status: long ? 'wait-long' : 'wait-short', side: trendSide, headline: `Waiting for a ${word(trendSide).toLowerCase()} setup`, entry: null, stop, target, trigger, signalBarsAgo: null, barsLeft: null, unrealizedR: null, steps, checks };
}
