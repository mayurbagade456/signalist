import { computeDominanceMapper } from './dominance-mapper';
import { computeFlowEngine } from './flow-engine';
import type { BtSignal } from './backtest';
import type { Candle, Side } from './types';

// Dominance candles from the older indicators, as backtester signals (stop at the DOM candle's extreme)
export function dominanceSignals(candles: Candle[]): BtSignal[] {
    return computeDominanceMapper(candles)
        .markers.filter((m) => m.kind === 'DOM_BULL' || m.kind === 'DOM_BEAR')
        .map((m) => {
            const side: Side = m.kind === 'DOM_BULL' ? 1 : -1;
            return { index: m.index, side, stop: side === 1 ? candles[m.index].l : candles[m.index].h };
        });
}

export function flowSignals(candles: Candle[]): BtSignal[] {
    return computeFlowEngine(candles).doms.map((d) => ({
        index: d.index,
        side: d.side,
        stop: d.side === 1 ? candles[d.index].l : candles[d.index].h,
    }));
}

function mulberry32(seed: number) {
    return () => {
        seed |= 0;
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Null hypothesis: random entries in the direction of the long-term trend with the same ATR-based stop.
// A signal set that cannot beat this adds nothing beyond "trade with the trend".
export function randomTrendSignals(candles: Candle[], emaTrend: number[], atrVal: number[], probability: number, seed: number): BtSignal[] {
    const rand = mulberry32(seed);
    const out: BtSignal[] = [];

    for (let i = 210; i < candles.length; i++) {
        if (rand() > probability || !(atrVal[i] > 0)) continue;
        const side: Side = candles[i].c > emaTrend[i] ? 1 : -1;
        out.push({ index: i, side, stop: candles[i].c - side * 1.8 * atrVal[i] });
    }
    return out;
}
