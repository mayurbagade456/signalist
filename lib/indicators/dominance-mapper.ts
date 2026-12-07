import { atr, crossover, crossunder, dmi, ema, sma, supertrend, trueRange } from './ta';
import type {
    Candle,
    DominanceParams,
    DominanceResult,
    Side,
    SignalMarker,
    Trade,
    TradeStats,
} from './types';

// Defaults match the Pine Script "Dominance Mapper V2" inputs.
export const DEFAULT_PARAMS: DominanceParams = {
    atrLen: 14,
    stMult: 2.6,
    adxThresh: 18,
    diLen: 24,
    adxSmooth: 24,
    markerMode: 'Pullback',
    minBarsBetween: 12,
    pullEmaLen: 50,
    pullCross: true,
    flipNeedsAdx: true,
    tEmaLen: 34,
    tAtrLen: 34,
    tMult: 1.7,
    domMinBodyPct: 85,
    domRangeMethod: 'ATR (Wilder)',
    domRangeLen: 10,
    domRangeMult: 1.5,
    requireStateAlign: false,
    noBackToBackDom: true,
    requireBreakOfSignal: true,
    requireOpenCloseRel: true,
    beFrac: 0.35,
};

export type DomEvent = { index: number; side: Side };

// Replays the "current trade visualizer" from the script, close-only:
// entry = DOM close, SL = DOM low/high, TP = one DOM length beyond the opposite extreme,
// stop moves to entry once price closes beFrac * DOM length in profit, and a first stop-out
// reverses once (1:1) before standing by until the next DOM candle.
// fillAtClose = false books exits at the plan levels (as the script draws them); true books them at the
// bar close that triggered them, which is what a close-only rule can actually achieve.
export function simulateTrades(candles: Candle[], doms: DomEvent[], beFrac: number, fillAtClose = false): Trade[] {
    const domAt = new Map(doms.map((d) => [d.index, d.side]));
    const trades: Trade[] = [];

    let cur: Trade | null = null;
    let standby = false;

    const close = (trade: Trade, index: number, outcome: Trade['outcome'], r: number) => {
        trade.closeIndex = index;
        trade.outcome = outcome;
        trade.r = r;
    };

    candles.forEach((bar, i) => {
        const dom = domAt.get(i);

        if (standby && dom) standby = false;

        if (!cur && !standby && dom) {
            const domLen = bar.h - bar.l;
            const entry = bar.c;
            const sl = dom === 1 ? bar.l : bar.h;
            cur = {
                side: dom,
                isReversal: false,
                openIndex: i,
                closeIndex: null,
                entry,
                initialSl: sl,
                sl,
                tp: dom === 1 ? bar.h + domLen : bar.l - domLen,
                beTrigger: entry + dom * beFrac * domLen,
                beMoved: false,
                outcome: 'open',
                r: null,
            };
            trades.push(cur);
        }

        if (!cur) return;
        const trade: Trade = cur;
        const side = trade.side;

        if (!trade.beMoved && (side === 1 ? bar.c >= trade.beTrigger : bar.c <= trade.beTrigger)) {
            trade.beMoved = true;
            trade.sl = trade.entry;
        }

        const risk = Math.abs(trade.entry - trade.initialSl) || 1;

        if (side === 1 ? bar.c >= trade.tp : bar.c <= trade.tp) {
            close(trade, i, 'tp', fillAtClose ? (side * (bar.c - trade.entry)) / risk : Math.abs(trade.tp - trade.entry) / risk);
            cur = null;
            return;
        }

        if (side === 1 ? bar.c <= trade.sl : bar.c >= trade.sl) {
            if (trade.beMoved) {
                close(trade, i, 'be', fillAtClose ? (side * (bar.c - trade.entry)) / risk : 0);
                cur = null;
            } else if (!trade.isReversal) {
                close(trade, i, 'reversed', fillAtClose ? (side * (bar.c - trade.entry)) / risk : -1);

                const entry = fillAtClose ? bar.c : trade.sl;
                const sl = trade.entry;
                const r2 = Math.abs(entry - sl);
                const reverse: Trade = {
                    side: (-side) as Side,
                    isReversal: true,
                    openIndex: i,
                    closeIndex: null,
                    entry,
                    initialSl: sl,
                    sl,
                    tp: entry + -side * r2,
                    beTrigger: entry + -side * beFrac * r2,
                    beMoved: false,
                    outcome: 'open',
                    r: null,
                };
                trades.push(reverse);
                cur = reverse;
            } else {
                close(trade, i, 'sl', fillAtClose ? (side * (bar.c - trade.entry)) / risk : -1);
                cur = null;
                standby = true;
            }
        }
    });

    return trades;
}

export function summarizeTrades(trades: Trade[]): TradeStats {
    const closed = trades.filter((t) => t.r !== null);
    const wins = closed.filter((t) => (t.r as number) > 0).length;
    const losses = closed.filter((t) => (t.r as number) < 0).length;
    const totalR = closed.reduce((sum, t) => sum + (t.r as number), 0);

    return {
        trades: closed.length,
        wins,
        losses,
        breakeven: closed.length - wins - losses,
        winRate: wins + losses > 0 ? wins / (wins + losses) : null,
        totalR,
        avgR: closed.length > 0 ? totalR / closed.length : null,
    };
}

export function computeDominanceMapper(candles: Candle[], overrides: Partial<DominanceParams> = {}): DominanceResult {
    const p: DominanceParams = { ...DEFAULT_PARAMS, ...overrides };
    const n = candles.length;
    const o = candles.map((c) => c.o);
    const h = candles.map((c) => c.h);
    const l = candles.map((c) => c.l);
    const c = candles.map((x) => x.c);

    const st = supertrend(h, l, c, p.stMult, p.atrLen);
    const { adx } = dmi(h, l, c, p.diLen, p.adxSmooth);
    const pullEma = ema(c, p.pullEmaLen);
    const tr = trueRange(h, l, c, true);
    const refRange = p.domRangeMethod === 'ATR (Wilder)' ? atr(h, l, c, p.domRangeLen) : sma(tr, p.domRangeLen);

    const basis = ema(c, p.tEmaLen);
    const band = atr(h, l, c, p.tAtrLen).map((v) => v * p.tMult);

    const state: Side[] = [];
    const markers: SignalMarker[] = [];
    const doms: DomEvent[] = [];

    let lastSignalBar: number | null = null;
    let lastDomBar: number | null = null;
    let labelMode: 0 | 1 | -1 = 0;
    // Last signal candle, used by the "relative to signal" DOM filters
    let sigBuy: { o: number; h: number; c: number } | null = null;
    let sigSell: { o: number; l: number; c: number } | null = null;

    for (let i = 0; i < n; i++) {
        // ta.supertrend reports -1 for an uptrend; the script's state treats +1 as bullish.
        // (The original script maps `stDirF > 0` to bullish, which is inverted - see README.)
        const stDir: Side = st.dir[i] < 0 ? 1 : -1;
        const s: Side = i === 0 ? stDir : adx[i] >= p.adxThresh ? stDir : state[i - 1];
        state.push(s);

        const flip = i > 0 && s !== state[i - 1];
        const isBuy = s === 1;
        const isSell = s === -1;
        const canSignal = lastSignalBar === null || i - lastSignalBar >= p.minBarsBetween;
        const adxOk = adx[i] >= p.adxThresh;

        const buyFlip = canSignal && flip && isBuy && (!p.flipNeedsAdx || adxOk);
        const sellFlip = canSignal && flip && isSell && (!p.flipNeedsAdx || adxOk);
        const buyPull = canSignal && isBuy && (p.pullCross ? crossover(c, pullEma, i) : c[i] > pullEma[i]);
        const sellPull = canSignal && isSell && (p.pullCross ? crossunder(c, pullEma, i) : c[i] < pullEma[i]);

        const buyMarker = p.markerMode === 'Flip' ? buyFlip : buyPull;
        const sellMarker = p.markerMode === 'Flip' ? sellFlip : sellPull;

        if (buyMarker || sellMarker) lastSignalBar = i;
        if (buyMarker) {
            sigBuy = { o: o[i], h: h[i], c: c[i] };
            labelMode = 1;
            markers.push({ index: i, kind: 'UP' });
        }
        if (sellMarker) {
            sigSell = { o: o[i], l: l[i], c: c[i] };
            labelMode = -1;
            markers.push({ index: i, kind: 'DOWN' });
        }

        // Dominance candle: big body, big range relative to recent volatility
        const range = h[i] - l[i];
        const bodyPct = range > 0 ? (Math.abs(c[i] - o[i]) / range) * 100 : 0;
        const bigEnough = bodyPct >= p.domMinBodyPct && range >= p.domRangeMult * refRange[i];
        const bullRaw = c[i] > o[i] && bigEnough;
        const bearRaw = c[i] < o[i] && bigEnough;

        const okBuyMode = labelMode === 1 && (!p.requireStateAlign || isBuy);
        const okSellMode = labelMode === -1 && (!p.requireStateAlign || isSell);

        const buyBreakOk = !p.requireBreakOfSignal || (sigBuy !== null && c[i] > sigBuy.h);
        const sellBreakOk = !p.requireBreakOfSignal || (sigSell !== null && c[i] < sigSell.l);
        const buyRelOk = !p.requireOpenCloseRel || (sigBuy !== null && o[i] > sigBuy.o && c[i] > sigBuy.c);
        const sellRelOk = !p.requireOpenCloseRel || (sigSell !== null && o[i] < sigSell.o && c[i] < sigSell.c);

        const domAllowed = !p.noBackToBackDom || lastDomBar === null || i - lastDomBar > 1;
        const bullDom = okBuyMode && bullRaw && buyBreakOk && buyRelOk && domAllowed;
        const bearDom = okSellMode && bearRaw && sellBreakOk && sellRelOk && domAllowed;

        if (bullDom || bearDom) lastDomBar = i;
        if (bullDom) {
            markers.push({ index: i, kind: 'DOM_BULL' });
            doms.push({ index: i, side: 1 });
        }
        if (bearDom) {
            markers.push({ index: i, kind: 'DOM_BEAR' });
            doms.push({ index: i, side: -1 });
        }
    }

    const trades = simulateTrades(candles, doms, p.beFrac);
    const last = n - 1;
    const upper = basis[last] + band[last];
    const lower = basis[last] - band[last];

    return {
        params: p,
        state,
        adx,
        supertrend: st.line,
        pullEma,
        markers,
        trades,
        openTrade: trades.find((t) => t.outcome === 'open') ?? null,
        target: { basis: basis[last], upper, lower, now: state[last] === 1 ? upper : lower },
        stats: summarizeTrades(trades),
    };
}
