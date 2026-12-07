import type { Candle } from './types';

// Mechanical support / resistance: swing pivots confirmed `k` candles after they form, so a level is
// only ever used once it could really have been known (no lookahead).
export type Pivot = { index: number; confirmedAt: number; price: number };

export function findPivots(candles: Candle[], k: number) {
    const highs: Pivot[] = [];
    const lows: Pivot[] = [];
    for (let j = k; j < candles.length - k; j++) {
        let isHigh = true;
        let isLow = true;
        for (let m = 1; m <= k; m++) {
            if (candles[j - m].h >= candles[j].h || candles[j + m].h > candles[j].h) isHigh = false;
            if (candles[j - m].l <= candles[j].l || candles[j + m].l < candles[j].l) isLow = false;
        }
        if (isHigh) highs.push({ index: j, confirmedAt: j + k, price: candles[j].h });
        if (isLow) lows.push({ index: j, confirmedAt: j + k, price: candles[j].l });
    }
    return { highs, lows };
}

export class Levels {
    constructor(
        private highs: Pivot[],
        private lows: Pivot[],
        private lookback: number
    ) {}

    private active(list: Pivot[], i: number) {
        return list.filter((p) => p.confirmedAt <= i && i - p.index <= this.lookback);
    }

    // Closest confirmed resistance above `price`, if any
    resistanceAbove(i: number, price: number): number | null {
        const above = this.active(this.highs, i).map((p) => p.price).filter((p) => p > price);
        return above.length ? Math.min(...above) : null;
    }

    // Closest confirmed support below `price`, if any
    supportBelow(i: number, price: number): number | null {
        const below = this.active(this.lows, i).map((p) => p.price).filter((p) => p < price);
        return below.length ? Math.max(...below) : null;
    }
}

// Round-number step for a price, e.g. 3,800 -> 100, 52 -> 1, 1.08 -> 0.1
export function roundStep(price: number): number {
    return 10 ** (Math.floor(Math.log10(price)) - 1);
}

// First round number strictly beyond `from` in direction `side`
export function nextRoundNumber(from: number, side: 1 | -1): number {
    const step = roundStep(from);
    return side === 1 ? (Math.floor(from / step) + 1) * step : (Math.ceil(from / step) - 1) * step;
}
