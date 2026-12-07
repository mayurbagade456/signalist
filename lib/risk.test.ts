import { describe, expect, it } from 'vitest';
import { sizePosition } from './risk';
import { directionFor, isTriggered } from './alerts';

describe('sizePosition', () => {
    it('sizes a long so the stop loses the chosen share of the account', () => {
        const r = sizePosition({ account: 10000, riskPct: 1, entry: 100, stop: 95, target: 110 });

        expect(r).toMatchObject({ valid: true, side: 'long', units: 20, riskAmount: 100, rewardAmount: 200, rr: 2 });
        expect(r.positionValue).toBe(2000);
        expect(r.positionPct).toBe(20);
        expect(r.breakEvenWinRate).toBeCloseTo(1 / 3, 10);
    });

    it('handles shorts when the stop is above the entry', () => {
        const r = sizePosition({ account: 10000, riskPct: 1, entry: 100, stop: 104, target: 92 });

        expect(r).toMatchObject({ side: 'short', units: 25, rr: 2 });
    });

    it('allows fractional units for small budgets and rounds down', () => {
        const r = sizePosition({ account: 1000, riskPct: 1, entry: 60000, stop: 58000 });

        expect(r.units).toBe(0.005);
        expect(r.riskAmount).toBeLessThanOrEqual(10);
    });

    it('adds round-trip costs and warns when they are large', () => {
        const r = sizePosition({ account: 10000, riskPct: 1, entry: 100, stop: 99.5, costBps: 10 });

        expect(r.costAmount).toBeCloseTo(r.positionValue * 0.002, 10);
        expect(r.warnings.some((w) => w.startsWith('Costs'))).toBe(true);
    });

    it('warns about leverage, concentration, aggressive risk and a wrong-side target', () => {
        const r = sizePosition({ account: 10000, riskPct: 5, entry: 100, stop: 99, target: 90 });

        expect(r.warnings.join(' ')).toMatch(/aggressive/);
        expect(r.warnings.join(' ')).toMatch(/leverage/);
        expect(r.warnings.join(' ')).toMatch(/wrong side/);
    });

    it('rejects invalid input', () => {
        expect(sizePosition({ account: 0, riskPct: 1, entry: 100, stop: 95 }).valid).toBe(false);
        expect(sizePosition({ account: 1000, riskPct: 1, entry: 100, stop: 100 }).valid).toBe(false);
    });
});

describe('alerts', () => {
    it('triggers on the right side of the target', () => {
        expect(isTriggered({ direction: 'above', target: 100 }, 100)).toBe(true);
        expect(isTriggered({ direction: 'above', target: 100 }, 99.9)).toBe(false);
        expect(isTriggered({ direction: 'below', target: 100 }, 100)).toBe(true);
        expect(isTriggered({ direction: 'below', target: 100 }, 100.1)).toBe(false);
    });

    it('derives the direction from the current price', () => {
        expect(directionFor(110, 100)).toBe('above');
        expect(directionFor(90, 100)).toBe('below');
    });
});
