import type { Side } from './types';
import type { Timeframe } from './timeframes';

export type PlanStatus = 'enter-long' | 'enter-short' | 'open-long' | 'open-short' | 'wait-long' | 'wait-short' | 'no-trade';

export type PlanCheck = { label: string; ok: boolean; detail: string };

export type EventRiskInfo = { title: string; currency: string; time: number; minutesAway: number };

export type PlanValidation = {
    level: 'tested' | 'none' | 'untested';
    text: string;
};

export type TradePlan = {
    timeframe: Timeframe;
    status: PlanStatus;
    side: 'long' | 'short' | null;
    headline: string;
    entry: number | null;
    stop: number | null;
    target: number | null;
    trigger: number | null; // wait states: the candle close that would start the next trade
    rr: number;
    signalBarsAgo: number | null;
    barsLeft: number | null; // candles left before the time stop (open trades)
    unrealizedR: number | null;
    steps: string[];
    checks: PlanCheck[];
    events: EventRiskInfo[];
    eventBlackout: boolean;
    validation: PlanValidation;
};

export type ChartTrade = {
    side: Side;
    signalIndex: number;
    openIndex: number;
    closeIndex: number | null;
    entry: number;
    stop: number;
    tp: number | null;
    outcome: 'tp' | 'sl' | 'be' | 'trail' | 'gap' | 'time' | 'open';
    r: number | null;
};

export type PlanStats = {
    trades: number;
    winRate: number | null;
    avgR: number | null;
    totalR: number;
};
