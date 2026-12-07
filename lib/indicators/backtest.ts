import type { Candle, Side } from './types';

// A realistic, indicator-agnostic backtester used to compare signal sets fairly.
//  - a signal on bar i is acted on at the OPEN of bar i + 1
//  - exits use intrabar highs/lows; within one bar the stop is checked before the target
//  - a bar that opens beyond the stop fills at the open (gap), not at the stop
//  - round-trip costs are charged in R
//  - one trade at a time per instrument

export type BtSignal = {
    index: number; // bar on whose close the signal is known
    side: Side;
    stop: number; // absolute stop price
    tp?: number; // optional absolute target (overrides plan.rr)
};

export type BtPlan = {
    rr: number | null; // fixed target in multiples of risk; null = no fixed target
    beAtR: number | null; // move the stop to entry once price has traded this many R in profit
    trail: { activateR: number; atrMult: number } | null; // ATR trailing stop once activateR is reached
    maxBars: number; // time stop (exit at the close)
    costBps: number; // cost per side, in basis points of price
};

export type BtExit = 'tp' | 'sl' | 'be' | 'trail' | 'gap' | 'time' | 'open';

export type BtTrade = {
    side: Side;
    signalIndex: number;
    openIndex: number;
    closeIndex: number;
    entry: number;
    stop: number; // initial stop
    tp: number | null;
    exit: number;
    risk: number;
    grossR: number;
    r: number; // net of costs
    reason: BtExit;
};

// includeOpen = true also returns a trade that is still running at the end of the data (reason 'open').
export function runBacktest(candles: Candle[], signals: BtSignal[], plan: BtPlan, atr?: number[], includeOpen = false): BtTrade[] {
    const trades: BtTrade[] = [];
    const ordered = [...signals].sort((a, b) => a.index - b.index);
    let lastClose = -1;

    for (const sig of ordered) {
        const start = sig.index + 1;
        if (start >= candles.length || sig.index < lastClose) continue;

        const side = sig.side;
        const entry = candles[start].o;
        let stop = sig.stop;
        const risk = side === 1 ? entry - stop : stop - entry;
        if (!(risk > 0)) continue;

        const tp = sig.tp ?? (plan.rr !== null ? entry + side * plan.rr * risk : null);
        if (tp !== null && (side === 1 ? tp <= entry : tp >= entry)) continue;

        let trailing = false;
        let result: { exit: number; reason: BtExit; index: number } | null = null;

        for (let j = start; j < candles.length && !result; j++) {
            const bar = candles[j];
            const moved = stop !== sig.stop;

            // Opening gap through the stop (or favourably through the target)
            if (j > start) {
                if (side === 1 ? bar.o <= stop : bar.o >= stop) {
                    result = { exit: bar.o, reason: 'gap', index: j };
                    break;
                }
                if (tp !== null && (side === 1 ? bar.o >= tp : bar.o <= tp)) {
                    result = { exit: bar.o, reason: 'tp', index: j };
                    break;
                }
            }

            if (side === 1 ? bar.l <= stop : bar.h >= stop) {
                result = { exit: stop, reason: trailing ? 'trail' : moved ? 'be' : 'sl', index: j };
            } else if (tp !== null && (side === 1 ? bar.h >= tp : bar.l <= tp)) {
                result = { exit: tp, reason: 'tp', index: j };
            } else if (j - start + 1 >= plan.maxBars) {
                result = { exit: bar.c, reason: 'time', index: j };
            } else {
                // Tighten the stop for the next bar using what this bar showed
                const reached = (side === 1 ? bar.h - entry : entry - bar.l) / risk;
                if (plan.beAtR !== null && reached >= plan.beAtR) {
                    stop = side === 1 ? Math.max(stop, entry) : Math.min(stop, entry);
                }
                if (plan.trail && atr && (trailing || reached >= plan.trail.activateR)) {
                    trailing = true;
                    const candidate = bar.c - side * plan.trail.atrMult * atr[j];
                    stop = side === 1 ? Math.max(stop, candidate) : Math.min(stop, candidate);
                }
            }
        }

        if (!result) {
            if (!includeOpen) continue;
            const lastIndex = candles.length - 1;
            result = { exit: candles[lastIndex].c, reason: 'open', index: lastIndex };
        }

        const grossR = (side * (result.exit - entry)) / risk;
        const costR = (2 * (plan.costBps / 10000) * entry) / risk;
        trades.push({
            side,
            signalIndex: sig.index,
            openIndex: start,
            closeIndex: result.index,
            entry,
            stop: sig.stop,
            tp,
            exit: result.exit,
            risk,
            grossR,
            r: grossR - costR,
            reason: result.reason,
        });
        lastClose = result.index;
    }

    return trades;
}

export type BtStats = {
    n: number;
    winRate: number | null;
    avgR: number | null;
    sumR: number;
    profitFactor: number | null;
    tStat: number | null;
};

export function summarizeBacktest(rs: number[]): BtStats {
    const n = rs.length;
    if (n === 0) return { n, winRate: null, avgR: null, sumR: 0, profitFactor: null, tStat: null };

    const sumR = rs.reduce((a, b) => a + b, 0);
    const avgR = sumR / n;
    const gains = rs.filter((r) => r > 0).reduce((a, b) => a + b, 0);
    const losses = -rs.filter((r) => r < 0).reduce((a, b) => a + b, 0);
    const sd = Math.sqrt(rs.reduce((a, b) => a + (b - avgR) ** 2, 0) / Math.max(1, n - 1));

    return {
        n,
        winRate: rs.filter((r) => r > 0).length / n,
        avgR,
        sumR,
        profitFactor: losses > 0 ? gains / losses : null,
        tStat: sd > 0 ? avgR / (sd / Math.sqrt(n)) : null,
    };
}
