import type { Candle, DominanceResult, MarkerKind, Side, SignalMarker, Trade, TradeStats } from './types';
import type { Timeframe } from './timeframes';

export type TimeframeSignal = {
    timeframe: Timeframe;
    bias: 'bullish' | 'bearish';
    adx: number | null;
    trending: boolean; // ADX at or above the script's threshold
    lastClose: number;
    asOf: number; // time of the latest candle
    lastMarker: { kind: MarkerKind; barsAgo: number } | null;
    trade: {
        side: 'long' | 'short';
        isReversal: boolean;
        entry: number;
        sl: number;
        tp: number;
        beMoved: boolean;
        barsOpen: number;
    } | null;
    target: number;
    stats: TradeStats;
    bars: number;
};

export type Confluence = {
    bullish: number;
    bearish: number;
    total: number;
    label: string;
};

// Candles plus indicator output for the visible window; indices are relative to `candles`.
export type ChartPayload = {
    symbol: string;
    timeframe: Timeframe;
    candles: Candle[];
    state: Side[];
    adx: number[];
    supertrend: number[];
    pullEma: number[];
    markers: SignalMarker[];
    trades: Trade[];
    target: DominanceResult['target'];
    signal: TimeframeSignal;
};
