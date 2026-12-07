import type { Candle } from './types';
import type { Timeframe } from './timeframes';
import type { ChartTrade, PlanStats, PlanStatus, TradePlan, Trend } from './plan-types';

export type TimeframeSignal = {
    timeframe: Timeframe;
    trend: Trend; // the plan engine's trend: 1 up, -1 down, 0 mixed
    adx: number | null;
    trending: boolean; // ADX at or above the entry threshold
    lastClose: number;
    asOf: number; // time of the latest candle
    bars: number;
    plan: { status: PlanStatus; side: 'long' | 'short' | null; headline: string; unrealizedR: number | null };
    stats: PlanStats; // plan engine replayed over the loaded history
};

export type Confluence = {
    up: number;
    down: number;
    mixed: number;
    total: number;
    label: string;
};

// Candles plus indicator output for the visible window; indices are relative to `candles`.
export type ChartPayload = {
    symbol: string;
    timeframe: Timeframe;
    candles: Candle[]; // the last one may still be forming
    trend: Trend[];
    adx: number[];
    emaFast: number[]; // 21-EMA (closed candles only)
    emaTrend: number[]; // 200-EMA (closed candles only)
    trades: ChartTrade[];
    freshSignal: { index: number; side: 1 | -1 } | null;
    plan: TradePlan;
    signal: TimeframeSignal;
};
