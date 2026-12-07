import { ema, rma, sma } from './ta';
import type { Candle } from './types';

export function rsi(src: number[], len: number): number[] {
    const gain = src.map((v, i) => (i === 0 ? NaN : Math.max(0, v - src[i - 1])));
    const loss = src.map((v, i) => (i === 0 ? NaN : Math.max(0, src[i - 1] - v)));
    const ag = rma(gain, len);
    const al = rma(loss, len);
    return ag.map((g, i) => (al[i] === 0 ? 100 : 100 - 100 / (1 + g / al[i])));
}

// Width of the Bollinger Bands relative to the middle band
export function bollingerWidth(src: number[], len: number, mult = 2): number[] {
    const mid = sma(src, len);
    return src.map((_, i) => {
        if (isNaN(mid[i])) return NaN;
        let variance = 0;
        for (let k = i - len + 1; k <= i; k++) variance += (src[k] - mid[i]) ** 2;
        return (2 * mult * Math.sqrt(variance / len)) / mid[i];
    });
}

// Share of the previous `lookback` values that are below the current value (0 = lowest, 1 = highest)
export function percentRank(values: number[], i: number, lookback: number): number {
    if (i < lookback || isNaN(values[i])) return NaN;
    let below = 0;
    for (let k = i - lookback; k < i; k++) if (values[k] < values[i]) below++;
    return below / lookback;
}

export function highest(values: number[], i: number, len: number, offset = 1): number {
    let max = -Infinity;
    for (let k = i - len - offset + 1; k <= i - offset; k++) if (k >= 0) max = Math.max(max, values[k]);
    return max;
}

export function lowest(values: number[], i: number, len: number, offset = 1): number {
    let min = Infinity;
    for (let k = i - len - offset + 1; k <= i - offset; k++) if (k >= 0) min = Math.min(min, values[k]);
    return min;
}

// Trend direction of the DAILY chart for every intraday bar, using only daily bars that had already closed.
// +1 = EMA(fast) > EMA(slow) and price above EMA(slow); -1 = the mirror image; 0 = mixed.
export function higherTimeframeTrend(intraday: Candle[], daily: Candle[], fast = 50, slow = 200): number[] {
    const closes = daily.map((d) => d.c);
    const emaFast = ema(closes, fast);
    const emaSlow = ema(closes, slow);
    const trend = daily.map((d, i) => {
        if (i < slow || isNaN(emaSlow[i])) return 0;
        if (emaFast[i] > emaSlow[i] && d.c > emaSlow[i]) return 1;
        if (emaFast[i] < emaSlow[i] && d.c < emaSlow[i]) return -1;
        return 0;
    });

    const out: number[] = [];
    let j = -1;
    for (const bar of intraday) {
        // advance to the last daily bar that closed before this intraday bar
        while (j + 1 < daily.length && daily[j + 1].t + 86400 <= bar.t) j++;
        out.push(j >= 0 ? trend[j] : 0);
    }
    return out;
}

export type AssetClass = 'stock' | 'etf' | 'commodity' | 'forex' | 'crypto';

const nyHourMinute = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: 'numeric', hour12: false });

// Is this bar inside the part of the day with the best liquidity for the instrument?
//  - US stocks/ETFs: skip the opening 30 minutes and the final hour
//  - forex and commodities: London + New York hours (07:00-20:00 UTC)
//  - crypto: always
export function inLiquidSession(cls: AssetClass, t: number): boolean {
    if (cls === 'crypto') return true;
    const date = new Date(t * 1000);

    if (cls === 'stock' || cls === 'etf') {
        const parts = nyHourMinute.formatToParts(date);
        const hour = Number(parts.find((p) => p.type === 'hour')?.value) % 24;
        const minute = Number(parts.find((p) => p.type === 'minute')?.value);
        const minutes = hour * 60 + minute;
        return minutes >= 10 * 60 && minutes < 15 * 60;
    }

    const utc = date.getUTCHours();
    const day = date.getUTCDay();
    return day >= 1 && day <= 5 && utc >= 7 && utc < 20;
}
