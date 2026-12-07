import { atr, dmi, ema, sma } from './ta';
import { summarizeTrades, type DomEvent } from './dominance-mapper';
import type { Candle, Side, SignalMarker, Trade, TradeStats } from './types';

// Port of the Pine Script "Institutional Dominance & Flow Engine [V3 Pro]".
export type FlowParams = {
    fastLen: number;
    slowLen: number;
    adxLen: number;
    adxMin: number;
    useTrendFil: boolean;
    domBodyPct: number;
    volMult: number;
    volSmaLen: number;
    atrRangeLen: number;
    rangeMult: number;
    rrRatio: number;
    useBe: boolean;
    beRMult: number;
};

export const DEFAULT_FLOW_PARAMS: FlowParams = {
    fastLen: 21,
    slowLen: 55,
    adxLen: 14,
    adxMin: 20,
    useTrendFil: true,
    domBodyPct: 75,
    volMult: 1.4,
    volSmaLen: 20,
    atrRangeLen: 14,
    rangeMult: 1.3,
    rrRatio: 1.8,
    useBe: true,
    beRMult: 0.8,
};

export type FairValueGap = { index: number; side: Side; top: number; bottom: number };

export type SimOptions = {
    rrRatio: number;
    useBe: boolean;
    beRMult: number;
    // The Pine script opens a trade and then manages it on the same bar, using that bar's own
    // high/low. The stop sits at that bar's extreme, so it is always "hit" immediately.
    // false = manage from the next bar onward (what the script clearly intends).
    manageOnEntryBar: boolean;
};

// Wick-sensitive simulator from section 4 of the script: entry at the DOM close, stop at the DOM
// extreme, target = rrRatio * risk, optional break-even once price trades beRMult * risk in profit.
// Within one bar the stop is checked before the target (conservative) and break-even before the stop.
export function simulateRR(candles: Candle[], doms: DomEvent[], opts: SimOptions): Trade[] {
    const domAt = new Map(doms.map((d) => [d.index, d.side]));
    const trades: Trade[] = [];
    let cur: Trade | null = null;

    const finish = (trade: Trade, i: number, outcome: Trade['outcome'], r: number) => {
        trade.closeIndex = i;
        trade.outcome = outcome;
        trade.r = r;
        cur = null;
    };

    candles.forEach((bar, i) => {
        const dom = domAt.get(i);

        if (!cur && dom) {
            const entry = bar.c;
            const sl = dom === 1 ? bar.l : bar.h;
            const risk = Math.abs(entry - sl);
            cur = {
                side: dom,
                isReversal: false,
                openIndex: i,
                closeIndex: null,
                entry,
                initialSl: sl,
                sl,
                tp: entry + dom * risk * opts.rrRatio,
                beTrigger: entry + dom * risk * opts.beRMult,
                beMoved: false,
                outcome: 'open',
                r: null,
            };
            trades.push(cur);
            if (!opts.manageOnEntryBar) return;
        }

        if (!cur) return;
        const trade: Trade = cur;
        const side = trade.side;

        if (opts.useBe && !trade.beMoved && (side === 1 ? bar.h >= trade.beTrigger : bar.l <= trade.beTrigger)) {
            trade.beMoved = true;
            trade.sl = trade.entry;
        }

        if (side === 1 ? bar.l <= trade.sl : bar.h >= trade.sl) {
            finish(trade, i, trade.beMoved ? 'be' : 'sl', trade.beMoved ? 0 : -1);
        } else if (side === 1 ? bar.h >= trade.tp : bar.l <= trade.tp) {
            finish(trade, i, 'tp', opts.rrRatio);
        }
    });

    return trades;
}

export type FlowResult = {
    params: FlowParams;
    emaFast: number[];
    emaSlow: number[];
    adx: number[];
    markers: SignalMarker[];
    doms: DomEvent[];
    zones: FairValueGap[];
    trades: Trade[];
    openTrade: Trade | null;
    stats: TradeStats;
    bias: Side;
};

export function computeFlowEngine(
    candles: Candle[],
    overrides: Partial<FlowParams> = {},
    sim: Partial<SimOptions> = {}
): FlowResult {
    const p: FlowParams = { ...DEFAULT_FLOW_PARAMS, ...overrides };
    const h = candles.map((c) => c.h);
    const l = candles.map((c) => c.l);
    const c = candles.map((x) => x.c);

    const emaFast = ema(c, p.fastLen);
    const emaSlow = ema(c, p.slowLen);
    const { adx } = dmi(h, l, c, p.adxLen, p.adxLen);
    const volMa = sma(candles.map((x) => x.v), p.volSmaLen);
    const atrVal = atr(h, l, c, p.atrRangeLen);

    const markers: SignalMarker[] = [];
    const doms: DomEvent[] = [];
    const zones: FairValueGap[] = [];

    candles.forEach((bar, i) => {
        const range = bar.h - bar.l;
        const bodyRatio = range > 0 ? (Math.abs(bar.c - bar.o) / range) * 100 : 0;
        const rangeValid = range >= atrVal[i] * p.rangeMult;
        const volExpansion = bar.v >= volMa[i] * p.volMult;
        const regimeActive = !p.useTrendFil || adx[i] >= p.adxMin;
        const strong = bodyRatio >= p.domBodyPct && rangeValid && volExpansion && regimeActive;

        const bull = bar.c > bar.o && strong && (!p.useTrendFil || emaFast[i] > emaSlow[i]);
        const bear = bar.c < bar.o && strong && (!p.useTrendFil || emaFast[i] < emaSlow[i]);

        if (bull) {
            markers.push({ index: i, kind: 'DOM_BULL' });
            doms.push({ index: i, side: 1 });
            if (i >= 2 && bar.l > candles[i - 2].h) zones.push({ index: i, side: 1, top: bar.l, bottom: candles[i - 2].h });
        }
        if (bear) {
            markers.push({ index: i, kind: 'DOM_BEAR' });
            doms.push({ index: i, side: -1 });
            if (i >= 2 && bar.h < candles[i - 2].l) zones.push({ index: i, side: -1, top: candles[i - 2].l, bottom: bar.h });
        }
    });

    const trades = simulateRR(candles, doms, {
        rrRatio: p.rrRatio,
        useBe: p.useBe,
        beRMult: p.beRMult,
        manageOnEntryBar: false,
        ...sim,
    });
    const last = candles.length - 1;

    return {
        params: p,
        emaFast,
        emaSlow,
        adx,
        markers,
        doms,
        zones,
        trades,
        openTrade: trades.find((t) => t.outcome === 'open') ?? null,
        stats: summarizeTrades(trades),
        bias: emaFast[last] >= emaSlow[last] ? 1 : -1,
    };
}
