import { describe, expect, it } from 'vitest';
import { buildTradePlan, dropFormingCandle, runPlanEngine, toChartTrades } from './plan-engine';
import { inBlackout, relevantCurrencies } from '../economic-calendar';
import type { Candle } from './types';

function series(n: number, drift: number, wave = 0.012): Candle[] {
    let price = 100;
    return Array.from({ length: n }, (_, i) => {
        const open = price;
        const close = open * (1 + drift + Math.sin(i / 7) * wave);
        price = close;
        return { t: 1_700_000_000 + i * 14400, o: open, h: Math.max(open, close) * 1.004, l: Math.min(open, close) * 0.996, c: close, v: 1000 };
    });
}

describe('dropFormingCandle', () => {
    const candles = series(10, 0.001);
    const last = candles[candles.length - 1];

    it('drops the newest candle while its period is still running', () => {
        expect(dropFormingCandle(candles, '4h', last.t + 3600)).toHaveLength(9);
    });

    it('keeps it once the period has ended', () => {
        expect(dropFormingCandle(candles, '4h', last.t + 14400)).toHaveLength(10);
    });
});

describe('plan engine', () => {
    const candles = series(900, 0.002);
    const engine = runPlanEngine(candles, '4h');

    it('only takes signals when volatility is at or above its median', () => {
        expect(engine.signals.length).toBeGreaterThan(0);
        engine.signals.forEach((s) => expect(engine.atrRank[s.index]).toBeGreaterThanOrEqual(0.5));
    });

    it('uses a 2R target and a stop on the correct side', () => {
        engine.trades.forEach((t) => {
            const risk = t.side * (t.entry - t.stop);
            expect(risk).toBeGreaterThan(0);
            expect(t.tp).toBeCloseTo(t.entry + t.side * 2 * risk, 8);
        });
    });

    it('reports at most one running trade and no closeIndex for it', () => {
        const chart = toChartTrades(engine.trades);
        const running = chart.filter((t) => t.outcome === 'open');
        expect(running.length).toBeLessThanOrEqual(1);
        running.forEach((t) => expect(t.closeIndex).toBeNull());
    });

    it('builds a plan with numbered steps, a checklist and the timeframe validation', () => {
        const plan = buildTradePlan({ timeframe: '4h', full: candles, closedCount: candles.length, engine, events: [], blackout: false });

        expect(plan.steps.length).toBeGreaterThan(2);
        expect(plan.checks.map((c) => c.label)).toContain('Pullback to the 21-EMA');
        expect(plan.validation.level).toBe('tested');
        if (plan.status.startsWith('wait')) {
            expect(plan.trigger).not.toBeNull();
            expect(plan.stop).not.toBeNull();
            expect(plan.target).not.toBeNull();
        }
    });

    it('marks 1H as having no validated edge', () => {
        const plan = buildTradePlan({ timeframe: '1h', full: candles, closedCount: candles.length, engine, events: [], blackout: false });
        expect(plan.validation.level).toBe('none');
    });

    it('refuses to start a new trade during a news blackout', () => {
        const signalBar = engine.signals[engine.signals.length - 1];
        const cut = candles.slice(0, signalBar.index + 1);
        const e = runPlanEngine(cut, '4h');
        const events = [{ title: 'FOMC', currency: 'USD', time: 0, minutesAway: 10 }];
        const plan = buildTradePlan({ timeframe: '4h', full: cut, closedCount: cut.length, engine: e, events, blackout: true });

        expect(plan.eventBlackout).toBe(true);
        expect(plan.status.startsWith('enter')).toBe(false);
    });
});

describe('plan consistency', () => {
    const candles = series(900, 0.002);
    const full = runPlanEngine(candles, '4h');

    it('explains an open trade with the conditions that held when it was taken', () => {
        const first = full.trades.find((t) => t.reason !== 'open');
        expect(first).toBeDefined();
        const cut = candles.slice(0, (first as { openIndex: number }).openIndex + 2);
        const engine = runPlanEngine(cut, '4h');
        const plan = buildTradePlan({ timeframe: '4h', full: cut, closedCount: cut.length, engine, events: [], blackout: false });

        expect(plan.status).toMatch(/^open-/);
        expect(plan.checksTitle).toMatch(/took this trade/);
        expect(plan.checks.find((c) => c.label === 'Trigger candle')?.ok).toBe(true);
        expect(plan.checks.find((c) => c.label === 'Clear trend')?.ok).toBe(true);
    });

    it('says no trade, and why, whenever the trend series is mixed', () => {
        // a long rally that turns into a long decline passes through mixed trends
        let price = 100;
        const turning: Candle[] = Array.from({ length: 900 }, (_, i) => {
            const open = price;
            const close = open * (1 + (i < 450 ? 0.003 : -0.003) + Math.sin(i / 7) * 0.012);
            price = close;
            return { t: 1_700_000_000 + i * 14400, o: open, h: Math.max(open, close) * 1.004, l: Math.min(open, close) * 0.996, c: close, v: 1000 };
        });
        const trend = runPlanEngine(turning, '4h').trend;
        const i = trend.findIndex((t, k) => k > 300 && t === 0);
        expect(i).toBeGreaterThan(0);

        const cut = turning.slice(0, i + 1);
        const engine = runPlanEngine(cut, '4h');
        const plan = buildTradePlan({ timeframe: '4h', full: cut, closedCount: cut.length, engine, events: [], blackout: false });

        // an earlier trade may still be running; otherwise the plan must agree with the trend series
        if (!plan.status.startsWith('open')) {
            expect(plan.status).toBe('no-trade');
            expect(plan.checks.find((c) => c.label === 'Clear trend')?.ok).toBe(false);
            expect(plan.steps.join(' ')).toMatch(/mixed/);
        }
    });
    it('counts where earlier trades ended', () => {
        const s = full.stats;
        expect(s.targetHits + s.stopHits + s.timeouts).toBe(s.trades);
    });

    it('flags a recent extreme that sits between the entry and the target', () => {
        const waiting = candles.map((_, k) => k).filter((k) => k > 400);
        let found = false;
        for (const k of waiting.slice(0, 120)) {
            const cut = candles.slice(0, k + 1);
            const engine = runPlanEngine(cut, '4h');
            const plan = buildTradePlan({ timeframe: '4h', full: cut, closedCount: cut.length, engine, events: [], blackout: false });
            if (plan.obstacle) {
                found = true;
                expect(plan.steps.join(' ')).toMatch(/CAUTION/);
                expect(plan.obstacle.rMultiple).toBeLessThan(2.0001);
                break;
            }
        }
        expect(found).toBe(true);
    });
});

describe('economic calendar helpers', () => {
    it('maps instruments to the currencies that move them', () => {
        expect(relevantCurrencies('EURUSD=X')).toEqual(['EUR', 'USD']);
        expect(relevantCurrencies('JPY=X')).toEqual(['USD', 'JPY']);
        expect(relevantCurrencies('GC=F')).toEqual(['USD']);
        expect(relevantCurrencies('AAPL')).toEqual(['USD']);
    });

    it('blacks out 30 minutes before to 60 minutes after a release', () => {
        const at = (minutesAway: number) => [{ title: 'CPI', currency: 'USD', time: 0, minutesAway }];
        expect(inBlackout(at(30))).toBe(true);
        expect(inBlackout(at(-60))).toBe(true);
        expect(inBlackout(at(31))).toBe(false);
        expect(inBlackout(at(-61))).toBe(false);
    });
});
