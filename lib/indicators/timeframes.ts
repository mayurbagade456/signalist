export type Timeframe = '5m' | '15m' | '1h' | '4h' | '1d' | '1wk';

export const TIMEFRAMES: {
    value: Timeframe;
    label: string;
    interval: string; // Yahoo Finance interval to request
    range: string; // how much history to request
    aggregate?: number; // build each candle from this many source candles (4h = 4 x 1h)
}[] = [
    { value: '5m', label: '5m', interval: '5m', range: '1mo' },
    { value: '15m', label: '15m', interval: '15m', range: '1mo' },
    { value: '1h', label: '1H', interval: '1h', range: '6mo' },
    { value: '4h', label: '4H', interval: '1h', range: '6mo', aggregate: 4 },
    { value: '1d', label: '1D', interval: '1d', range: '2y' },
    { value: '1wk', label: '1W', interval: '1wk', range: '10y' },
];

export const isTimeframe = (value: string): value is Timeframe => TIMEFRAMES.some((t) => t.value === value);
