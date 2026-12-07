import { atr, dmi, ema, sma } from './ta';
import type { BtPlan, BtSignal } from './backtest';
import type { Candle, Side } from './types';

// "Trend Pullback Momentum" (V4): trade momentum candles that resume a confirmed trend after a pullback.
//  1. Trend    - fast EMA beyond slow EMA, price on the same side of a rising/falling long EMA
//  2. Strength - ADX above a floor, so ranging markets are skipped
//  3. Pullback - price tagged the fast EMA within the last few bars (no chasing extended moves)
//  4. Trigger  - a strong candle in the trend direction that closes beyond the previous bar's extreme
//  5. Risk     - stop beyond the recent swing, clamped to 1-2.5 ATR so risk is never absurdly tight or wide

export type TrendPullbackParams = {
    fastLen: number;
    slowLen: number;
    trendLen: number;
    adxLen: number;
    adxMin: number;
    atrLen: number;
    pullbackBars: number;
    minBodyPct: number; // body as % of the candle range
    minCloseLocation: number; // 0.65 = close within the top 35% of the range for longs
    minRangeAtr: number;
    volSmaLen: number;
    volMult: number; // only applied when the instrument reports volume
    swingBars: number;
    minStopAtr: number;
    maxStopAtr: number;
};

export const DEFAULT_V4: TrendPullbackParams = {
    fastLen: 21,
    slowLen: 55,
    trendLen: 200,
    adxLen: 14,
    adxMin: 20,
    atrLen: 14,
    pullbackBars: 8,
    minBodyPct: 50,
    minCloseLocation: 0.65,
    minRangeAtr: 0.9,
    volSmaLen: 20,
    volMult: 1,
    swingBars: 5,
    minStopAtr: 1,
    maxStopAtr: 2.5,
};

export type TrendPullbackResult = {
    params: TrendPullbackParams;
    signals: BtSignal[];
    emaFast: number[];
    emaSlow: number[];
    emaTrend: number[];
    adx: number[];
    atr: number[];
    bias: Side;
};

export function computeTrendPullback(candles: Candle[], overrides: Partial<TrendPullbackParams> = {}): TrendPullbackResult {
    const p: TrendPullbackParams = { ...DEFAULT_V4, ...overrides };
    const h = candles.map((c) => c.h);
    const l = candles.map((c) => c.l);
    const c = candles.map((x) => x.c);

    const emaFast = ema(c, p.fastLen);
    const emaSlow = ema(c, p.slowLen);
    const emaTrend = ema(c, p.trendLen);
    const { adx } = dmi(h, l, c, p.adxLen, p.adxLen);
    const atrVal = atr(h, l, c, p.atrLen);
    const volMa = sma(candles.map((x) => x.v), p.volSmaLen);
    const warmup = Math.max(p.trendLen, p.slowLen) + 10;

    const signals: BtSignal[] = [];

    for (let i = warmup; i < candles.length; i++) {
        const bar = candles[i];
        const prev = candles[i - 1];
        const range = bar.h - bar.l;
        if (range <= 0 || !(atrVal[i] > 0) || !(adx[i] >= p.adxMin)) continue;

        const body = (Math.abs(bar.c - bar.o) / range) * 100;
        const strong = body >= p.minBodyPct && range >= p.minRangeAtr * atrVal[i];
        const volumeOk = !(volMa[i] > 0) || bar.v >= volMa[i] * p.volMult;
        if (!strong || !volumeOk) continue;

        const upTrend = emaFast[i] > emaSlow[i] && bar.c > emaTrend[i] && emaTrend[i] > emaTrend[i - 10];
        const downTrend = emaFast[i] < emaSlow[i] && bar.c < emaTrend[i] && emaTrend[i] < emaTrend[i - 10];

        let tagged = false;
        let swingLow = bar.l;
        let swingHigh = bar.h;
        for (let k = 1; k <= Math.max(p.pullbackBars, p.swingBars); k++) {
            const q = candles[i - k];
            if (k <= p.pullbackBars) {
                if (upTrend && q.l <= emaFast[i - k]) tagged = true;
                if (downTrend && q.h >= emaFast[i - k]) tagged = true;
            }
            if (k < p.swingBars) {
                swingLow = Math.min(swingLow, q.l);
                swingHigh = Math.max(swingHigh, q.h);
            }
        }
        if (!tagged) continue;

        const clamp = (dist: number) => Math.min(p.maxStopAtr * atrVal[i], Math.max(p.minStopAtr * atrVal[i], dist));

        if (upTrend && bar.c > bar.o && bar.c > emaFast[i] && bar.c >= bar.l + p.minCloseLocation * range && bar.c > prev.h) {
            signals.push({ index: i, side: 1, stop: bar.c - clamp(bar.c - swingLow + 0.1 * atrVal[i]) });
        } else if (downTrend && bar.c < bar.o && bar.c < emaFast[i] && bar.c <= bar.h - p.minCloseLocation * range && bar.c < prev.l) {
            signals.push({ index: i, side: -1, stop: bar.c + clamp(swingHigh - bar.c + 0.1 * atrVal[i]) });
        }
    }

    const last = candles.length - 1;
    return { params: p, signals, emaFast, emaSlow, emaTrend, adx, atr: atrVal, bias: emaFast[last] >= emaSlow[last] ? 1 : -1 };
}

// Exit styles evaluated for V4 (chosen on the training period only)
export const V4_PLANS: Record<string, Omit<BtPlan, 'maxBars' | 'costBps'>> = {
    'target 1.5R': { rr: 1.5, beAtR: null, trail: null },
    'target 2R': { rr: 2, beAtR: null, trail: null },
    'target 3R': { rr: 3, beAtR: null, trail: null },
    'trail 2.5 ATR': { rr: null, beAtR: null, trail: { activateR: 1, atrMult: 2.5 } },
};
