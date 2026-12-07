import { runBacktest, summarizeBacktest, type BtPlan, type BtSignal, type BtTrade } from './backtest';
import { percentRank } from './intraday-filters';
import { computeTrendPullback, DEFAULT_V4, type TrendPullbackResult } from './trend-pullback';
import type { Candle } from './types';
import type { Timeframe } from './timeframes';
import type { ChartTrade, EventRiskInfo, PlanCheck, PlanStats, PlanValidation, TradePlan, Trend } from './plan-types';

// The "Plan engine" = V4 trend-pullback-momentum entries, taken only when volatility is at or above its
// 100-bar median (ATR rank >= 50 %), with a 2R target and an ATR/swing stop. On 4H this was the only
// rule that stayed positive in older data, newer data, every asset class and with 3x costs.
export const PLAN_SETTINGS = { minAtrRank: 0.5, atrRankLookback: 100, targetR: 2, costBps: 3, obstacleBars: 60 } as const;

const MAX_BARS: Record<Timeframe, number> = { '5m': 60, '15m': 60, '1h': 72, '4h': 60, '1d': 60, '1wk': 40 };
const PERIOD_SECONDS: Record<Timeframe, number> = { '5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '1d': 86400, '1wk': 604800 };
const TF_NAME: Record<Timeframe, string> = { '5m': '5-minute', '15m': '15-minute', '1h': '1-hour', '4h': '4-hour', '1d': 'daily', '1wk': 'weekly' };

export const VALIDATION: Record<Timeframe, PlanValidation> = {
    '4h': {
        level: 'tested',
        text: 'Tested on 66 instruments over 2 years: about +0.15R per trade after costs, roughly 43% of trades win (so about 57% do not reach the target). A modest edge that held in older and newer data. It is not a guarantee.',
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
    trend: Trend[]; // per closed candle: 21/55-EMA order and price against a rising or falling 200-EMA
    signals: BtSignal[];
    trades: BtTrade[];
    stats: PlanStats;
};

function trendSeries(v4: TrendPullbackResult, closed: Candle[]): Trend[] {
    return closed.map((bar, i) => {
        if (i < 10 || Number.isNaN(v4.emaTrend[i]) || Number.isNaN(v4.emaSlow[i])) return 0;
        if (v4.emaFast[i] > v4.emaSlow[i] && bar.c > v4.emaTrend[i] && v4.emaTrend[i] > v4.emaTrend[i - 10]) return 1;
        if (v4.emaFast[i] < v4.emaSlow[i] && bar.c < v4.emaTrend[i] && v4.emaTrend[i] < v4.emaTrend[i - 10]) return -1;
        return 0;
    });
}

export function runPlanEngine(closed: Candle[], timeframe: Timeframe): PlanEngineResult {
    const v4 = computeTrendPullback(closed);
    const atrRank = closed.map((_, i) => percentRank(v4.atr, i, PLAN_SETTINGS.atrRankLookback));
    const signals = v4.signals.filter((s) => atrRank[s.index] >= PLAN_SETTINGS.minAtrRank);

    const plan: BtPlan = { rr: PLAN_SETTINGS.targetR, beAtR: null, trail: null, maxBars: MAX_BARS[timeframe], costBps: PLAN_SETTINGS.costBps };
    const trades = runBacktest(closed, signals, plan, v4.atr, true);

    const finished = trades.filter((t) => t.reason !== 'open');
    const summary = summarizeBacktest(finished.map((t) => t.r));
    const stats: PlanStats = {
        trades: summary.n,
        winRate: summary.winRate,
        avgR: summary.avgR,
        totalR: summary.sumR,
        targetHits: finished.filter((t) => t.reason === 'tp').length,
        stopHits: finished.filter((t) => t.reason === 'sl' || t.reason === 'gap').length,
        timeouts: finished.filter((t) => t.reason === 'time').length,
    };

    return { v4, atrRank, trend: trendSeries(v4, closed), signals, trades, stats };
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

// A recent high (long) or low (short) between the entry and the target: price has turned there before
function findObstacle(closed: Candle[], side: 'long' | 'short', entry: number, stop: number, target: number | null) {
    if (target === null) return null;
    const window = closed.slice(-PLAN_SETTINGS.obstacleBars);
    const level = side === 'long' ? Math.max(...window.map((c) => c.h)) : Math.min(...window.map((c) => c.l));
    const risk = Math.abs(entry - stop);
    const inBetween = side === 'long' ? level > entry && level < target : level < entry && level > target;
    return inBetween && risk > 0 ? { price: level, rMultiple: Math.abs(level - entry) / risk } : null;
}

type PlanInput = {
    timeframe: Timeframe;
    full: Candle[]; // including the forming candle
    closedCount: number;
    engine: PlanEngineResult;
    events: EventRiskInfo[];
    blackout: boolean;
};

export function buildTradePlan({ timeframe, full, closedCount, engine, events, blackout }: PlanInput): TradePlan {
    const { v4, atrRank, signals, trades, trend } = engine;
    const closed = full.slice(0, closedCount);
    const i = closedCount - 1;
    const bar = closed[i];
    const now = full[full.length - 1].c;
    const tfName = TF_NAME[timeframe];
    const maxBars = MAX_BARS[timeframe];
    const rr = PLAN_SETTINGS.targetR;

    const base = { timeframe, rr, events, eventBlackout: blackout, validation: VALIDATION[timeframe], obstacle: null, checksTitle: 'Checklist for the next entry' };
    if (i < 0 || Number.isNaN(v4.emaTrend[i])) {
        return { ...base, status: 'no-trade', side: null, headline: 'Not enough history yet', entry: null, stop: null, target: null, trigger: null, signalBarsAgo: null, barsLeft: null, unrealizedR: null, steps: ['Not enough candles to compute the plan for this timeframe.'], checks: [] };
    }

    // The conditions of the entry rule, measured at candle `at` for a trade in direction `side`
    const checksAt = (at: number, side: 'long' | 'short' | null, triggered: boolean): PlanCheck[] => {
        let pulledBack = false;
        for (let k = 1; k <= DEFAULT_V4.pullbackBars && at - k >= 0; k++) {
            const q = closed[at - k];
            if (side === 'long' && q.l <= v4.emaFast[at - k]) pulledBack = true;
            if (side === 'short' && q.h >= v4.emaFast[at - k]) pulledBack = true;
        }
        const trendNow = trend[at];
        return [
            {
                label: 'Clear trend',
                ok: trendNow !== 0,
                detail: trendNow === 0 ? `price ${closed[at].c > v4.emaTrend[at] ? 'is above' : 'is below'} the 200-EMA (~${price(v4.emaTrend[at])}) while the 21-EMA is ${v4.emaFast[at] > v4.emaSlow[at] ? 'above' : 'below'} the 55-EMA, so the signals disagree` : `21-EMA ${trendNow === 1 ? 'above' : 'below'} 55-EMA and price ${trendNow === 1 ? 'above' : 'below'} the ${trendNow === 1 ? 'rising' : 'falling'} 200-EMA`,
            },
            { label: 'Trend strength', ok: v4.adx[at] >= DEFAULT_V4.adxMin, detail: `ADX ${v4.adx[at].toFixed(0)} (needs ${DEFAULT_V4.adxMin}+)` },
            { label: 'Pullback to the 21-EMA', ok: pulledBack, detail: pulledBack ? 'price tagged the 21-EMA within the last 8 candles' : `no touch of the 21-EMA (~${price(v4.emaFast[at])}) in the last 8 candles` },
            { label: 'Volatility is expanding', ok: atrRank[at] >= PLAN_SETTINGS.minAtrRank, detail: `ATR is at the ${(atrRank[at] * 100).toFixed(0)}th percentile of the last 100 candles (needs 50+)` },
            { label: 'Trigger candle', ok: triggered, detail: triggered ? 'a strong candle closed beyond the previous candle' : 'no strong candle closing beyond the previous candle yet' },
            { label: 'No major news', ok: !blackout, detail: blackout ? 'a high-impact release is within the no-trade window' : events.length ? 'a release is coming, see the note' : 'no high-impact release nearby' },
        ];
    };

    const eventNote = events.length
        ? `News: ${events[0].title} (${events[0].currency}) ${events[0].minutesAway >= 0 ? `in ${events[0].minutesAway} min` : `${-events[0].minutesAway} min ago`}. Do not open new trades from 30 min before to 60 min after high-impact releases.`
        : null;

    const fresh = signals.find((s) => s.index === i) ?? null;
    const open = trades.find((t) => t.reason === 'open') ?? null;

    // --- 1) a trade from an earlier signal is still running ---
    if (open) {
        const side: 'long' | 'short' = open.side === 1 ? 'long' : 'short';
        const barsOpen = open.closeIndex - open.openIndex + 1;
        const left = Math.max(0, maxBars - barsOpen);
        const unrealized = (open.side * (now - open.entry)) / open.risk;
        const chaseLimit = open.entry + open.side * 0.5 * open.risk;
        const obstacle = findObstacle(closed, side, open.entry, open.stop, open.tp);
        const steps = [
            `If you took this trade: stay in. Entry ${price(open.entry)}, stop-loss ${price(open.stop)}, take-profit ${price(open.tp as number)}. Price now ${price(now)} (${unrealized >= 0 ? '+' : ''}${unrealized.toFixed(2)}R).`,
            `STOP-LOSS ${price(open.stop)}: ${pctDist(open.entry, open.stop)} ${side === 'long' ? 'below' : 'above'} the entry. Never move it further away.`,
            `TAKE-PROFIT ${price(open.tp as number)}: twice the distance to the stop. This is a statistical target, not a forecast: most trades in the replay did not reach it.`,
            `Time stop: if neither level is hit within ${left} more ${tfName} candles, close at market.`,
            `Not in yet? Only enter while price is still ${side === 'long' ? 'at or below' : 'at or above'} ${price(chaseLimit)} (within half the risk of the entry). Beyond that, skip it.`,
            `NEXT ENTRY: the engine takes one trade at a time. After this one closes, wait for a pullback to the 21-EMA (~${price(v4.emaFast[i])}) and a new signal candle.`,
        ];
        if (obstacle) steps.splice(3, 0, `CAUTION: the recent ${side === 'long' ? 'high' : 'low'} at ${price(obstacle.price)} is only ${obstacle.rMultiple.toFixed(1)}R from your entry and sits before the target. If price stalls there, consider taking profit or tightening the stop; the plan itself does not do that.`);
        if (eventNote) steps.push(eventNote);
        return { ...base, obstacle, checksTitle: 'Why the engine took this trade', status: open.side === 1 ? 'open-long' : 'open-short', side, headline: `${side === 'long' ? 'LONG' : 'SHORT'} trade running (${unrealized >= 0 ? '+' : ''}${unrealized.toFixed(1)}R)`, entry: open.entry, stop: open.stop, target: open.tp, trigger: null, signalBarsAgo: i - open.signalIndex, barsLeft: left, unrealizedR: unrealized, steps, checks: checksAt(open.signalIndex, side, true) };
    }

    // --- 2) the last closed candle just gave a signal ---
    if (fresh) {
        const side: 'long' | 'short' = fresh.side === 1 ? 'long' : 'short';
        const risk = fresh.side * (now - fresh.stop);
        if (risk > 0 && !blackout) {
            const target = now + fresh.side * rr * risk;
            const obstacle = findObstacle(closed, side, now, fresh.stop, target);
            const steps = [
                `ENTER ${side === 'long' ? 'LONG' : 'SHORT'} NOW: the last closed ${tfName} candle is a signal. Enter at market (about ${price(now)}) or at the next candle's open.`,
                `STOP-LOSS ${price(fresh.stop)}: ${pctDist(now, fresh.stop)} ${side === 'long' ? 'below' : 'above'} your entry, beyond the recent swing. Place it right after you enter.`,
                `TAKE-PROFIT ${price(target)}: twice the distance to the stop (${rr}R). This is a statistical target, not a forecast: most trades in the replay did not reach it.`,
                `Time stop: if neither level is hit within ${maxBars} ${tfName} candles, close at market.`,
                `Size it so the stop loses at most 1% of your account (use the calculator below).`,
                `NEXT ENTRY: after this trade closes, wait for a new pullback to the 21-EMA (~${price(v4.emaFast[i])}) and another signal candle.`,
            ];
            if (obstacle) steps.splice(3, 0, `CAUTION: the recent ${side === 'long' ? 'high' : 'low'} at ${price(obstacle.price)} is only ${obstacle.rMultiple.toFixed(1)}R away and sits before the target. If price stalls there, consider taking profit.`);
            if (eventNote) steps.push(eventNote);
            return { ...base, obstacle, checksTitle: 'Why the engine took this trade', status: side === 'long' ? 'enter-long' : 'enter-short', side, headline: `${word(side)} setup: enter now`, entry: now, stop: fresh.stop, target, trigger: null, signalBarsAgo: 0, barsLeft: maxBars, unrealizedR: 0, steps, checks: checksAt(i, side, true) };
        }
    }

    // --- 3) nothing active: say what to wait for ---
    const trendSide: 'long' | 'short' | null = trend[i] === 1 ? 'long' : trend[i] === -1 ? 'short' : null;
    const checks = checksAt(i, trendSide, false);

    if (!trendSide) {
        const above = bar.c > v4.emaTrend[i];
        return {
            ...base,
            checks,
            status: 'no-trade',
            side: null,
            headline: 'No trade: the trend is mixed',
            entry: null, stop: null, target: null, trigger: null, signalBarsAgo: null, barsLeft: null, unrealizedR: null,
            steps: [
                `NO ENTRY: the engine only trades pullbacks inside a clear trend, and this one is mixed: ${checks[0].detail}.`,
                above
                    ? `To get a BUY setup: the 21-EMA (~${price(v4.emaFast[i])}) must move above the 55-EMA (~${price(v4.emaSlow[i])}) while price stays above the 200-EMA.`
                    : `To get a BUY setup: price must close back above the 200-EMA (~${price(v4.emaTrend[i])}) and it must start rising, with the 21-EMA above the 55-EMA. For a SELL setup, the 21-EMA must fall below the 55-EMA.`,
                `Check again after the next ${tfName} candle closes. Doing nothing is a valid position.`,
                ...(eventNote ? [eventNote] : []),
            ],
        };
    }

    const long = trendSide === 'long';
    const trigger = long ? bar.h : bar.l;
    const swing = long ? Math.min(...closed.slice(-4).map((c) => c.l)) : Math.max(...closed.slice(-4).map((c) => c.h));
    const atr = v4.atr[i];
    const dist = Math.min(DEFAULT_V4.maxStopAtr * atr, Math.max(DEFAULT_V4.minStopAtr * atr, Math.abs(trigger - swing) + 0.1 * atr));
    const stop = long ? trigger - dist : trigger + dist;
    const target = long ? trigger + rr * dist : trigger - rr * dist;
    const obstacle = findObstacle(closed, trendSide, trigger, stop, target);
    const missing = checks.filter((c) => !c.ok && c.label !== 'Trigger candle').map((c) => c.label[0].toLowerCase() + c.label.slice(1));

    const steps = [
        missing.length ? `NO ENTRY YET. Still missing: ${missing.join(', ')}.` : 'SETUP IS READY. Only the trigger candle is missing.',
        `NEXT ENTRY (${long ? 'BUY' : 'SELL'}): wait for a ${tfName} candle to close ${long ? 'above' : 'below'} ${price(trigger)} with a strong ${long ? 'green' : 'red'} body, then enter at the next candle's open.`,
        `STOP-LOSS would sit near ${price(stop)} (${pctDist(trigger, stop)} ${long ? 'below' : 'above'} the entry), beyond the recent swing.`,
        `TAKE-PROFIT would be near ${price(target)} (twice the distance to the stop).`,
        'Do nothing until that candle closes. Entering early is the most common way to lose to this plan.',
    ];
    if (obstacle) steps.splice(4, 0, `CAUTION: the recent ${long ? 'high' : 'low'} at ${price(obstacle.price)} would sit only ${obstacle.rMultiple.toFixed(1)}R from that entry, before the target.`);
    if (eventNote) steps.push(eventNote);

    return { ...base, obstacle, status: long ? 'wait-long' : 'wait-short', side: trendSide, headline: `Waiting for a ${word(trendSide).toLowerCase()} setup`, entry: null, stop, target, trigger, signalBarsAgo: null, barsLeft: null, unrealizedR: null, steps, checks };
}
