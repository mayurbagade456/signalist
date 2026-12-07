// Does support / resistance improve the trade plan? Tests mechanical S/R rules on commodities (gold, silver, ...)
// with older data to pick settings and newer data to judge them.
// Run: npx vite-node scripts/support-resistance-research.ts [1d|4h|1h ...]
import fs from 'node:fs';
import path from 'node:path';
import { runBacktest, summarizeBacktest, type BtPlan, type BtSignal, type BtTrade } from '../lib/indicators/backtest';
import { runPlanEngine } from '../lib/indicators/plan-engine';
import { Levels, findPivots, nextRoundNumber } from '../lib/indicators/levels';
import { randomTrendSignals } from '../lib/indicators/signal-adapters';
import { getCandles } from '../lib/market-data';
import type { Timeframe } from '../lib/indicators/timeframes';
import type { Candle } from '../lib/indicators/types';

type Cls = 'commodity' | 'other';
const UNIVERSE: { symbol: string; cls: Cls }[] = [
    ...['GC=F', 'SI=F', 'PL=F', 'HG=F', 'CL=F', 'NG=F', 'ZC=F', 'ZS=F'].map((symbol) => ({ symbol, cls: 'commodity' as Cls })),
    ...['AAPL', 'MSFT', 'NVDA', 'JPM', 'XOM', 'SPY', 'QQQ', 'GLD', 'SLV', 'EURUSD=X', 'GBPUSD=X', 'JPY=X', 'BTC-USD', 'ETH-USD'].map((symbol) => ({ symbol, cls: 'other' as Cls })),
];
const FRAMES: Record<string, { tf: Timeframe; range: string; maxBars: number }> = {
    '1d': { tf: '1d', range: '10y', maxBars: 60 },
    '4h': { tf: '4h', range: '2y', maxBars: 60 },
    '1h': { tf: '1h', range: '2y', maxBars: 72 },
};
const COST_BPS = 3;
const TRAIN_SHARE = 0.6;
const PIVOT_K = 5;
const LOOKBACK = 120;
const CACHE = path.join(__dirname, '.cache');

async function load(symbol: string, tf: Timeframe, range: string): Promise<Candle[] | null> {
    fs.mkdirSync(CACHE, { recursive: true });
    const file = path.join(CACHE, `${symbol.replace(/[^A-Za-z0-9]/g, '_')}-${tf}-${range}.json`);
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
    const candles = await getCandles(symbol, tf, range);
    if (candles) fs.writeFileSync(file, JSON.stringify(candles));
    return candles;
}

type Data = {
    symbol: string;
    cls: Cls;
    candles: Candle[];
    atr: number[];
    ema200: number[];
    base: BtSignal[];
    levels: Levels;
    trend: number[];
};

const risk = (s: BtSignal, d: Data) => s.side * (d.candles[s.index].c - s.stop);
const entryPx = (s: BtSignal, d: Data) => d.candles[s.index].c;

// Distance from entry to the nearest opposing level in R, or null when none is known
function roomR(s: BtSignal, d: Data): number | null {
    const px = entryPx(s, d);
    const r = risk(s, d);
    const level = s.side === 1 ? d.levels.resistanceAbove(s.index, px) : d.levels.supportBelow(s.index, px);
    return level === null || r <= 0 ? null : (s.side * (level - px)) / r;
}

type Variant = { name: string; note: string; build: (d: Data) => BtSignal[] };

const VARIANTS: Variant[] = [
    { name: 'Random with trend (null)', note: 'same stop style, random entries', build: (d) => randomTrendSignals(d.candles, d.ema200, d.atr, 0.02, 1) },
    { name: 'A. Plan engine (baseline)', note: 'trend pullback + volatility, 2R', build: (d) => d.base },
    {
        name: 'B. Skip if resistance blocks 2R',
        note: 'only trade when the next opposing level is 2R+ away',
        build: (d) => d.base.filter((s) => { const r = roomR(s, d); return r === null || r >= 2; }),
    },
    {
        name: 'B2. Only when level blocks 2R',
        note: 'the opposite of B (control)',
        build: (d) => d.base.filter((s) => { const r = roomR(s, d); return r !== null && r < 2; }),
    },
    {
        name: 'C. Target at the level',
        note: 'take profit just before the opposing level if it is closer than 2R',
        build: (d) =>
            d.base.map((s) => {
                const r = roomR(s, d);
                if (r === null || r >= 2 || r < 0.8) return s;
                const px = entryPx(s, d);
                return { ...s, tp: px + s.side * (r * risk(s, d) - 0.1 * d.atr[s.index]) };
            }),
    },
    {
        name: 'D. Stop behind support/resistance',
        note: 'stop goes just beyond the nearest level inside 1-2.5 ATR',
        build: (d) =>
            d.base.map((s) => {
                const px = entryPx(s, d);
                const level = s.side === 1 ? d.levels.supportBelow(s.index, px) : d.levels.resistanceAbove(s.index, px);
                if (level === null) return s;
                const dist = Math.abs(px - level) + 0.2 * d.atr[s.index];
                if (dist < 1 * d.atr[s.index] || dist > 2.5 * d.atr[s.index]) return s;
                return { ...s, stop: px - s.side * dist };
            }),
    },
    {
        name: 'E. Entry near support/resistance',
        note: 'only when entry is within 1.5 ATR of a same-side level',
        build: (d) =>
            d.base.filter((s) => {
                const px = entryPx(s, d);
                const level = s.side === 1 ? d.levels.supportBelow(s.index, px) : d.levels.resistanceAbove(s.index, px);
                return level !== null && Math.abs(px - level) <= 1.5 * d.atr[s.index];
            }),
    },
    {
        name: 'F. No round number within 1R ahead',
        note: 'skip when a round number sits between entry and 1R',
        build: (d) =>
            d.base.filter((s) => {
                const px = entryPx(s, d);
                const round = nextRoundNumber(px, s.side);
                return Math.abs(round - px) > risk(s, d);
            }),
    },
    {
        name: 'G. Bounce off support in a trend (standalone)',
        note: 'uptrend, candle tags a confirmed support and closes up; mirror for shorts',
        build: (d) => bounces(d),
    },
    {
        name: 'H. Break of level in a trend (standalone)',
        note: 'trend candle closes beyond the nearest confirmed level',
        build: (d) => breaks(d),
    },
];

function bounces(d: Data): BtSignal[] {
    const out: BtSignal[] = [];
    for (let i = 220; i < d.candles.length; i++) {
        const bar = d.candles[i];
        const a = d.atr[i];
        if (!(a > 0) || d.trend[i] === 0) continue;
        if (d.trend[i] === 1) {
            const sup = d.levels.supportBelow(i, bar.c);
            if (sup !== null && bar.l <= sup + 0.3 * a && bar.l >= sup - 0.5 * a && bar.c > bar.o && bar.c > sup) out.push({ index: i, side: 1, stop: Math.min(bar.l, sup) - 0.5 * a });
        } else {
            const res = d.levels.resistanceAbove(i, bar.c);
            if (res !== null && bar.h >= res - 0.3 * a && bar.h <= res + 0.5 * a && bar.c < bar.o && bar.c < res) out.push({ index: i, side: -1, stop: Math.max(bar.h, res) + 0.5 * a });
        }
    }
    return out;
}

function breaks(d: Data): BtSignal[] {
    const out: BtSignal[] = [];
    for (let i = 220; i < d.candles.length; i++) {
        const bar = d.candles[i];
        const prev = d.candles[i - 1];
        const a = d.atr[i];
        if (!(a > 0) || d.trend[i] === 0) continue;
        if (d.trend[i] === 1) {
            const res = d.levels.resistanceAbove(i, prev.c);
            if (res !== null && prev.c < res && bar.c > res && bar.c > bar.o) out.push({ index: i, side: 1, stop: bar.c - 1.5 * a });
        } else {
            const sup = d.levels.supportBelow(i, prev.c);
            if (sup !== null && prev.c > sup && bar.c < sup && bar.c < bar.o) out.push({ index: i, side: -1, stop: bar.c + 1.5 * a });
        }
    }
    return out;
}

const fmt = (v: number | null, d = 3) => (v === null ? '   -  ' : v.toFixed(d));
const pct = (v: number | null) => (v === null ? '  - ' : `${(v * 100).toFixed(0)}%`.padStart(4));

async function runFrame(key: string) {
    const frame = FRAMES[key];
    const data: Data[] = [];
    for (const u of UNIVERSE) {
        const candles = await load(u.symbol, frame.tf, frame.range);
        if (!candles || candles.length < 500) continue;
        const engine = runPlanEngine(candles, frame.tf);
        const { highs, lows } = findPivots(candles, PIVOT_K);
        data.push({
            symbol: u.symbol,
            cls: u.cls,
            candles,
            atr: engine.v4.atr,
            ema200: engine.v4.emaTrend,
            base: engine.signals,
            levels: new Levels(highs, lows, LOOKBACK),
            trend: engine.trend,
        });
    }
    const nCom = data.filter((d) => d.cls === 'commodity').length;
    console.log(`\n##### ${key}: ${nCom} commodities + ${data.length - nCom} other instruments (levels = swing pivots, k=${PIVOT_K}, last ${LOOKBACK} candles)`);
    console.log(
        'variant'.padEnd(44),
        '| COMMODITIES older: n  avgR |  newer: n  win  avgR    PF     t |  ALL instruments newer: n  avgR     t'
    );

    const plan: BtPlan = { rr: 2, beAtR: null, trail: null, maxBars: frame.maxBars, costBps: COST_BPS };
    for (const v of VARIANTS) {
        const trades: (BtTrade & { cls: Cls; split: 'older' | 'newer' })[] = data.flatMap((d) =>
            runBacktest(d.candles, v.build(d), plan, d.atr).map((t) => ({ ...t, cls: d.cls, split: t.openIndex / d.candles.length < TRAIN_SHARE ? ('older' as const) : ('newer' as const) }))
        );
        const com = (s: 'older' | 'newer') => summarizeBacktest(trades.filter((t) => t.cls === 'commodity' && t.split === s).map((t) => t.r));
        const all = summarizeBacktest(trades.filter((t) => t.split === 'newer').map((t) => t.r));
        const o = com('older');
        const n = com('newer');
        console.log(
            v.name.padEnd(44),
            `| ${String(o.n).padStart(15)} ${fmt(o.avgR).padStart(6)} |`,
            String(n.n).padStart(7),
            pct(n.winRate),
            fmt(n.avgR).padStart(7),
            fmt(n.profitFactor, 2).padStart(5),
            fmt(n.tStat, 2).padStart(6),
            '|',
            String(all.n).padStart(24),
            fmt(all.avgR).padStart(7),
            fmt(all.tStat, 2).padStart(6)
        );
    }
}

async function main() {
    const keys = process.argv.slice(2).filter((a) => a in FRAMES);
    for (const key of keys.length ? keys : ['4h', '1h', '1d']) await runFrame(key);
}

main();
