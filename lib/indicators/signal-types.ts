import type { Candle, Side } from './types';
import type { Timeframe } from './timeframes';
import type { ChartTrade, PlanStats, PlanStatus, TradePlan } from './plan-types';

export type TimeframeSignal = {
    timeframe: Timeframe;
    bias: 'bullish' | 'bearish'; // SuperTrend + ADX direction
    adx: number | null;
    trending: boolean; // ADX at or above the threshold
    lastClose: number;
    asOf: number; // time of the latest candle
    bars: number;
    plan: { status: PlanStatus; side: 'long' | 'short' | null; headline: string; unrealizedR: number | null };
    stats: PlanStats; // plan engine replayed over the loaded history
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
    candles: Candle[]; // the last one may still be forming
    state: Side[];
    adx: number[];
    supertrend: number[];
    emaFast: number[]; // 21-EMA (closed candles only)
    emaTrend: number[]; // 200-EMA (closed candles only)
    trades: ChartTrade[];
    freshSignal: { index: number; side: Side } | null;
    plan: TradePlan;
    signal: TimeframeSignal;
};
