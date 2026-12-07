import { describe, expect, it } from 'vitest';
import { crossover, dmi, ema, rma, sma, supertrend, trueRange } from './ta';
import { computeDominanceMapper, simulateTrades, summarizeTrades } from './dominance-mapper';
import { simulateRR } from './flow-engine';
import type { Candle } from './types';

const bar = (o: number, h: number, l: number, c: number, t = 0): Candle => ({ t, o, h, l, c, v: 1000 });

// Deterministic pseudo-random numbers so the tests are repeatable
function mulberry32(seed: number) {
    return () => {
        seed |= 0;
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function randomWalk(n: number, drift: number, seed = 7): Candle[] {
    const rand = mulberry32(seed);
    let price = 100;
    return Array.from({ length: n }, (_, i) => {
        const open = price;
        const close = open * (1 + drift + (rand() - 0.5) * 0.02);
        const high = Math.max(open, close) * (1 + rand() * 0.006);
        const low = Math.min(open, close) * (1 - rand() * 0.006);
        price = close;
        return bar(open, high, low, close, i * 3600);
    });
}

describe('ta primitives', () => {
    it('ema seeds with the first value like Pine', () => {
        expect(ema([1, 2, 3], 3)).toEqual([1, 1.5, 2.25]);
    });

    it('sma needs a full window', () => {
        const out = sma([1, 2, 3, 4], 3);
        expect(out[0]).toBeNaN();
        expect(out.slice(2)).toEqual([2, 3]);
    });

    it('rma seeds with an sma then smooths with alpha = 1/len', () => {
        const out = rma([1, 2, 3, 4], 3);
        expect(out[2]).toBe(2);
        expect(out[3]).toBeCloseTo((1 / 3) * 4 + (2 / 3) * 2, 10);
    });

    it('true range uses the previous close', () => {
        expect(trueRange([10, 12], [8, 11], [9, 12])).toEqual([2, 3]);
    });

    it('crossover needs a strict cross', () => {
        expect(crossover([1, 3], [2, 2], 1)).toBe(true);
        expect(crossover([3, 4], [2, 2], 1)).toBe(false);
    });

    it('supertrend reports -1 in an uptrend and 1 in a downtrend', () => {
        const up = randomWalk(120, 0.004);
        const down = randomWalk(120, -0.004);
        const dirOf = (candles: Candle[]) =>
            supertrend(candles.map((c) => c.h), candles.map((c) => c.l), candles.map((c) => c.c), 2.6, 14).dir.at(-1);

        expect(dirOf(up)).toBe(-1);
        expect(dirOf(down)).toBe(1);
    });

    it('adx is higher in a steady trend than in noise', () => {
        const adxOf = (candles: Candle[]) =>
            dmi(candles.map((c) => c.h), candles.map((c) => c.l), candles.map((c) => c.c), 14, 14).adx.at(-1) as number;

        expect(adxOf(randomWalk(200, 0.006))).toBeGreaterThan(adxOf(randomWalk(200, 0)));
    });
});

describe('simulateTrades', () => {
    // Bullish DOM: entry 110, SL 100, TP 120, break-even trigger 113.5
    const dom = bar(100, 110, 100, 110);

    it('takes profit at one DOM length', () => {
        const trades = simulateTrades([dom, bar(110, 115, 109, 114), bar(114, 122, 113, 121)], [{ index: 0, side: 1 }], 0.35);

        expect(trades).toHaveLength(1);
        expect(trades[0]).toMatchObject({ outcome: 'tp', r: 1, beMoved: true, closeIndex: 2 });
    });

    it('moves the stop to entry and exits flat at break-even', () => {
        const trades = simulateTrades([dom, bar(110, 115, 109, 114), bar(114, 114, 108, 109)], [{ index: 0, side: 1 }], 0.35);

        expect(trades[0]).toMatchObject({ outcome: 'be', r: 0 });
    });

    it('reverses once on the first stop-out and can win 1:1', () => {
        const trades = simulateTrades([dom, bar(110, 110, 98, 99), bar(99, 99, 88, 89)], [{ index: 0, side: 1 }], 0.35);

        expect(trades.map((t) => t.outcome)).toEqual(['reversed', 'tp']);
        expect(trades[1]).toMatchObject({ side: -1, isReversal: true, entry: 100, initialSl: 110, tp: 90, r: 1 });
        expect(summarizeTrades(trades).totalR).toBe(0);
    });

    it('stands by after a lost reversal until the next DOM candle', () => {
        const candles = [
            dom, // long
            bar(110, 110, 98, 99), // stop -> reverse short at 100
            bar(99, 112, 99, 111), // reversal stopped out -> standby
            bar(111, 112, 110, 111), // no DOM, stays flat
            bar(111, 121, 111, 121), // bullish DOM re-arms and opens a trade
        ];
        const trades = simulateTrades(candles, [{ index: 0, side: 1 }, { index: 4, side: 1 }], 0.35);

        expect(trades.map((t) => t.outcome)).toEqual(['reversed', 'sl', 'open']);
        expect(trades[2].openIndex).toBe(4);
    });
    it('ignores new DOM candles while a trade is open', () => {
        const trades = simulateTrades([dom, bar(110, 111, 109, 111), bar(111, 121, 111, 121)], [{ index: 0, side: 1 }, { index: 2, side: 1 }], 0.35);

        expect(trades).toHaveLength(1);
    });

    it('mirrors the maths for bearish DOM candles', () => {
        const bear = bar(110, 110, 100, 100); // entry 100, SL 110, TP 90
        const trades = simulateTrades([bear, bar(100, 101, 89, 90)], [{ index: 0, side: -1 }], 0.35);

        expect(trades[0]).toMatchObject({ side: -1, initialSl: 110, tp: 90, outcome: 'tp', r: 1 });
    });
});

describe('computeDominanceMapper', () => {
    const candles = randomWalk(600, 0.0015, 42);
    const result = computeDominanceMapper(candles, { adxThresh: 12, minBarsBetween: 3, domMinBodyPct: 60, domRangeMult: 1 });

    it('returns one state per bar and a bullish bias in a clear uptrend', () => {
        expect(result.state).toHaveLength(candles.length);
        expect(result.state.at(-1)).toBe(1);
    });

    it('only flags DOM candles that are strong and point the right way', () => {
        const doms = result.markers.filter((m) => m.kind.startsWith('DOM'));
        expect(doms.length).toBeGreaterThan(0);

        for (const m of doms) {
            const c = candles[m.index];
            const bodyPct = (Math.abs(c.c - c.o) / (c.h - c.l)) * 100;
            expect(bodyPct).toBeGreaterThanOrEqual(60);
            expect(m.kind === 'DOM_BULL' ? c.c > c.o : c.c < c.o).toBe(true);
        }
    });

    it('never flags back-to-back DOM candles', () => {
        const idx = result.markers.filter((m) => m.kind.startsWith('DOM')).map((m) => m.index);
        idx.slice(1).forEach((i, k) => expect(i - idx[k]).toBeGreaterThan(1));
    });

    it('keeps trades consistent with the stats', () => {
        const closed = result.trades.filter((t) => t.outcome !== 'open');
        expect(result.stats.trades).toBe(closed.length);
        expect(result.trades.filter((t) => t.outcome === 'open').length).toBeLessThanOrEqual(1);
        expect(result.stats.wins + result.stats.losses + result.stats.breakeven).toBe(closed.length);
    });

    it('projects the target on the side of the current bias', () => {
        const { target } = result;
        expect(target.now).toBe(result.state.at(-1) === 1 ? target.upper : target.lower);
    });
});

describe('flow engine trade simulator', () => {
    const opts = { rrRatio: 2, useBe: true, beRMult: 0.8 };
    // Entry 110, stop 100 (the DOM low), risk 10, target 130, break-even trigger 118
    const dom = bar(100, 110, 100, 110);
    const doms = [{ index: 0, side: 1 as const }];

    it('stops out on the entry bar when it manages that bar, as the Pine script does', () => {
        const trades = simulateRR([dom, bar(110, 140, 109, 135)], doms, { ...opts, manageOnEntryBar: true });

        expect(trades[0]).toMatchObject({ outcome: 'sl', r: -1, closeIndex: 0 });
    });

    it('takes the target at rrRatio times the risk when managed from the next bar', () => {
        const trades = simulateRR([dom, bar(111, 131, 111, 130)], doms, { ...opts, manageOnEntryBar: false });

        expect(trades[0]).toMatchObject({ outcome: 'tp', r: 2, closeIndex: 1 });
    });

    it('moves to break-even on a wick and exits flat', () => {
        const trades = simulateRR([dom, bar(110, 119, 109, 112), bar(112, 113, 108, 109)], doms, { ...opts, manageOnEntryBar: false });

        expect(trades[0]).toMatchObject({ outcome: 'be', r: 0 });
    });

    it('checks the stop before the target when one bar touches both', () => {
        const trades = simulateRR([dom, bar(110, 135, 95, 120)], doms, { ...opts, useBe: false, manageOnEntryBar: false });

        expect(trades[0]).toMatchObject({ outcome: 'sl', r: -1 });
    });
});