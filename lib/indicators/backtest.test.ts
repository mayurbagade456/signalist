import { describe, expect, it } from 'vitest';
import { runBacktest, summarizeBacktest, type BtPlan } from './backtest';
import { computeTrendPullback } from './trend-pullback';
import type { Candle } from './types';

const bar = (o: number, h: number, l: number, c: number): Candle => ({ t: 0, o, h, l, c, v: 1000 });
const plan: BtPlan = { rr: 2, beAtR: null, trail: null, maxBars: 50, costBps: 0 };

describe('runBacktest', () => {
    // Signal on bar 0; entry at the open of bar 1 (100), stop 90 => risk 10, 2R target 120
    const signal = [{ index: 0, side: 1 as const, stop: 90 }];

    it('enters at the next bar open, not the signal close', () => {
        const trades = runBacktest([bar(95, 99, 94, 98), bar(100, 121, 99, 120)], signal, plan);

        expect(trades[0]).toMatchObject({ entry: 100, openIndex: 1, reason: 'tp', grossR: 2 });
    });

    it('checks the stop before the target when one bar touches both', () => {
        const trades = runBacktest([bar(95, 99, 94, 98), bar(100, 125, 89, 100)], signal, plan);

        expect(trades[0]).toMatchObject({ reason: 'sl', grossR: -1 });
    });

    it('fills at the open when a bar gaps through the stop', () => {
        const trades = runBacktest([bar(95, 99, 94, 98), bar(100, 105, 99, 101), bar(80, 85, 79, 82)], signal, plan);

        expect(trades[0]).toMatchObject({ reason: 'gap', exit: 80, grossR: -2 });
    });

    it('charges round-trip costs in R', () => {
        // 10 bps per side on a price of 100 => 0.2 price units round trip => 0.02R of a 10 point risk
        const trades = runBacktest([bar(95, 99, 94, 98), bar(100, 121, 99, 120)], signal, { ...plan, costBps: 10 });

        expect(trades[0].r).toBeCloseTo(2 - 0.02, 10);
    });

    it('moves the stop to break-even after the trigger', () => {
        const candles = [bar(95, 99, 94, 98), bar(100, 112, 99, 111), bar(111, 112, 99, 100)];
        const trades = runBacktest(candles, signal, { ...plan, beAtR: 1 });

        expect(trades[0]).toMatchObject({ reason: 'be', exit: 100, grossR: 0 });
    });

    it('trails the stop behind price once activated', () => {
        const atr = [2, 2, 2, 2];
        const candles = [bar(95, 99, 94, 98), bar(100, 112, 99, 111), bar(111, 130, 110, 128), bar(128, 129, 120, 121)];
        const trades = runBacktest(candles, signal, { rr: null, beAtR: null, trail: { activateR: 1, atrMult: 2 }, maxBars: 50, costBps: 0 }, atr);

        // trailing stop after bar 2 = 128 - 4 = 124, hit on bar 3
        expect(trades[0]).toMatchObject({ reason: 'trail', exit: 124 });
    });

    it('takes one trade at a time and ignores signals that arrive while in a trade', () => {
        const signals = [{ index: 0, side: 1 as const, stop: 90 }, { index: 1, side: 1 as const, stop: 90 }];
        const trades = runBacktest([bar(95, 99, 94, 98), bar(100, 105, 99, 101), bar(101, 125, 100, 124)], signals, plan);

        expect(trades).toHaveLength(1);
    });
});

describe('summarizeBacktest', () => {
    it('computes expectancy, profit factor and win rate', () => {
        const s = summarizeBacktest([2, -1, -1, 2]);

        expect(s).toMatchObject({ n: 4, avgR: 0.5, sumR: 2, winRate: 0.5, profitFactor: 2 });
    });
});

describe('computeTrendPullback', () => {
    it('only signals after warm-up and with a stop on the correct side', () => {
        let price = 100;
        const candles: Candle[] = Array.from({ length: 600 }, (_, i) => {
            const open = price;
            const wave = Math.sin(i / 7) * 0.012;
            const close = open * (1 + 0.002 + wave);
            price = close;
            return { t: i, o: open, h: Math.max(open, close) * 1.004, l: Math.min(open, close) * 0.996, c: close, v: 1000 };
        });
        const { signals } = computeTrendPullback(candles);

        expect(signals.length).toBeGreaterThan(0);
        for (const s of signals) {
            expect(s.index).toBeGreaterThanOrEqual(210);
            expect(s.side === 1 ? s.stop < candles[s.index].c : s.stop > candles[s.index].c).toBe(true);
        }
    });
});
