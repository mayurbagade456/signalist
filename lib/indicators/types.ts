export type Candle = {
    t: number; // unix seconds
    o: number;
    h: number;
    l: number;
    c: number;
    v: number;
};

export type Side = 1 | -1;

export type MarkerKind = 'UP' | 'DOWN' | 'DOM_BULL' | 'DOM_BEAR';

export type SignalMarker = {
    index: number;
    kind: MarkerKind;
};

export type TradeOutcome = 'open' | 'tp' | 'sl' | 'be' | 'reversed';

export type Trade = {
    side: Side;
    isReversal: boolean;
    openIndex: number;
    closeIndex: number | null;
    entry: number;
    initialSl: number;
    sl: number; // current stop (moves to entry once the break-even trigger closes)
    tp: number;
    beTrigger: number;
    beMoved: boolean;
    outcome: TradeOutcome;
    // Result in multiples of the initial risk (1R = distance from entry to the initial stop)
    r: number | null;
};

export type DominanceParams = {
    atrLen: number;
    stMult: number;
    adxThresh: number;
    diLen: number;
    adxSmooth: number;
    markerMode: 'Flip' | 'Pullback';
    minBarsBetween: number;
    pullEmaLen: number;
    pullCross: boolean;
    flipNeedsAdx: boolean;
    tEmaLen: number;
    tAtrLen: number;
    tMult: number;
    domMinBodyPct: number;
    domRangeMethod: 'ATR (Wilder)' | 'TR SMA';
    domRangeLen: number;
    domRangeMult: number;
    requireStateAlign: boolean;
    noBackToBackDom: boolean;
    requireBreakOfSignal: boolean;
    requireOpenCloseRel: boolean;
    beFrac: number;
};

export type TradeStats = {
    trades: number;
    wins: number;
    losses: number;
    breakeven: number;
    winRate: number | null; // wins / (wins + losses)
    totalR: number;
    avgR: number | null;
};

export type DominanceResult = {
    params: DominanceParams;
    state: Side[]; // 1 = bullish bias, -1 = bearish bias, per bar
    adx: number[];
    supertrend: number[];
    pullEma: number[];
    markers: SignalMarker[];
    trades: Trade[]; // closed and open
    openTrade: Trade | null;
    target: { basis: number; upper: number; lower: number; now: number };
    stats: TradeStats;
};
