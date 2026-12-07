// Validates the signal sets on many instruments with a train / test split.
// Run: npx vite-node scripts/validate-indicators.ts [1d|4h|1h ...]
import fs from 'node:fs';
import path from 'node:path';
import { runBacktest, summarizeBacktest, type BtPlan, type BtSignal, type BtStats, type BtTrade } from '../lib/indicators/backtest';
import { computeTrendPullback, V4_PLANS } from '../lib/indicators/trend-pullback';
import { dominanceSignals, flowSignals, randomTrendSignals } from '../lib/indicators/signal-adapters';
import { getCandles } from '../lib/market-data';
import type { Timeframe } from '../lib/indicators/timeframes';
import type { Candle } from '../lib/indicators/types';

const UNIVERSE: Record<string, string[]> = {
    stock: ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'META', 'TSLA', 'NFLX', 'AMD', 'INTC', 'ORCL', 'CRM', 'ADBE', 'JPM', 'BAC', 'GS', 'V', 'MA', 'WMT', 'COST', 'HD', 'MCD', 'NKE', 'KO', 'PEP', 'PG', 'JNJ', 'PFE', 'UNH', 'LLY', 'XOM', 'CVX', 'COP', 'BA', 'CAT', 'GE', 'DIS', 'T', 'VZ'],
    etf: ['SPY', 'QQQ', 'IWM', 'DIA', 'XLF', 'XLE', 'XLK', 'GLD', 'SLV', 'TLT', 'EEM'],
    commodity: ['GC=F', 'SI=F', 'CL=F', 'NG=F', 'HG=F'],
    forex: ['EURUSD=X', 'GBPUSD=X', 'JPY=X', 'AUDUSD=X', 'USDCAD=X', 'INR=X'],
    crypto: ['BTC-USD', 'ETH-USD', 'SOL-USD', 'XRP-USD', 'DOGE-USD'],
};

const FRAMES: Record<string, { tf: Timeframe; range: string; maxBars: number }> = {
    '1d': { tf: '1d', range: '10y', maxBars: 60 },
    '4h': { tf: '4h', range: '2y', maxBars: 90 },
    '1h': { tf: '1h', range: '2y', maxBars: 120 },
};

const COST_BPS = 5; // per side => 10 bps round trip
const TRAIN_SHARE = 0.6;
const CACHE = path.join(__dirname, '.cache');

async function load(symbol: string, tf: Timeframe, range: string): Promise<Candle[] | null> {
    fs.mkdirSync(CACHE, { recursive: true });
    const file = path.join(CACHE, `${symbol.replace(/[^A-Za-z0-9]/g, '_')}-${tf}-${range}.json`);
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));

    const candles = await getCandles(symbol, tf, range);
    if (candles) fs.writeFileSync(file, JSON.stringify(candles));
    return candles;
}

type Data = { symbol: string; cls: string; candles: Candle[] };
type Tagged = BtTrade & { symbol: string; cls: string; split: 'train' | 'test' };

const pct = (v: number | null) => (v === null ? '   -' : `${(v * 100).toFixed(0)}%`.padStart(4));
const num = (v: number | null, d = 3) => (v === null ? '-' : v.toFixed(d));

function collect(data: Data[], build: (d: Data) => BtTrade[]): Tagged[] {
    return data.flatMap((d) =>
        build(d).map((t) => ({
            ...t,
            symbol: d.symbol,
            cls: d.cls,
            split: t.openIndex / d.candles.length < TRAIN_SHARE ? ('train' as const) : ('test' as const),
        }))
    );
}

const stats = (trades: Tagged[], split: 'train' | 'test') => summarizeBacktest(trades.filter((t) => t.split === split).map((t) => t.r));

function breadth(trades: Tagged[], symbols: number) {
    const per = new Map<string, number[]>();
    trades.filter((t) => t.split === 'test').forEach((t) => per.set(t.symbol, [...(per.get(t.symbol) ?? []), t.r]));
    const eligible = [...per.values()].filter((rs) => rs.length >= 3);
    const positive = eligible.filter((rs) => rs.reduce((a, b) => a + b, 0) > 0).length;
    return `${positive}/${eligible.length} of ${symbols}`;
}

function printHeader(title: string) {
    console.log(`\n=== ${title}`);
    console.log(
        'system'.padEnd(46),
        '| TRAIN n'.padStart(10),
        'avgR'.padStart(7),
        '| TEST n'.padStart(10),
        'win'.padStart(5),
        'avgR'.padStart(7),
        'PF'.padStart(5),
        't'.padStart(6),
        '  symbols net-positive'
    );
}

function printRow(name: string, trades: Tagged[], symbols: number) {
    const a = stats(trades, 'train');
    const b = stats(trades, 'test');
    console.log(
        name.padEnd(46),
        `| ${a.n}`.padStart(10),
        num(a.avgR).padStart(7),
        `| ${b.n}`.padStart(10),
        pct(b.winRate).padStart(5),
        num(b.avgR).padStart(7),
        num(b.profitFactor, 2).padStart(5),
        num(b.tStat, 2).padStart(6),
        ' ',
        breadth(trades, symbols)
    );
}

async function runFrame(key: string) {
    const frame = FRAMES[key];
    const data: Data[] = [];
    for (const [cls, symbols] of Object.entries(UNIVERSE)) {
        for (const symbol of symbols) {
            const candles = await load(symbol, frame.tf, frame.range);
            if (candles && candles.length >= 400) data.push({ symbol, cls, candles });
            else console.log(`skip ${symbol} (${candles?.length ?? 0} bars)`);
        }
    }
    console.log(`\n##### ${key} candles: ${data.length} instruments, ${data.reduce((s, d) => s + d.candles.length, 0)} bars`);

    const base: Omit<BtPlan, 'rr' | 'beAtR' | 'trail'> = { maxBars: frame.maxBars, costBps: COST_BPS };
    const target15: BtPlan = { ...base, rr: 1.5, beAtR: null, trail: null };
    const withAtr = (d: Data) => computeTrendPullback(d.candles);

    const run = (d: Data, signals: BtSignal[], plan: BtPlan) => runBacktest(d.candles, signals, plan, withAtr(d).atr);

    // Same exit (1.5R target) for every signal set, so only the entries differ
    const systems: [string, (d: Data) => BtTrade[]][] = [
        ['Random entries with the trend (null test)', (d) => [1, 2, 3].flatMap((seed) => {
            const v4 = withAtr(d);
            return run(d, randomTrendSignals(d.candles, v4.emaTrend, v4.atr, 0.02, seed), target15);
        })],
        ['V2 dominance candles', (d) => run(d, dominanceSignals(d.candles), target15)],
        ['V3 dominance candles', (d) => run(d, flowSignals(d.candles), target15)],
        ['V4 trend pullback (default, 1.5R target)', (d) => run(d, computeTrendPullback(d.candles).signals, target15)],
    ];

    printHeader(`${key}: same 1.5R exit for all signal sets (10 bps round-trip cost)`);
    systems.forEach(([name, build]) => printRow(name, collect(data, build), data.length));

    // Tune V4 on the training period only, then look at the unseen test period
    const grid: { label: string; adxMin: number; plan: string }[] = [];
    for (const adxMin of [15, 20, 25]) for (const plan of Object.keys(V4_PLANS)) grid.push({ label: `ADX>=${adxMin}, ${plan}`, adxMin, plan });

    const scored = grid.map((g) => {
        const trades = collect(data, (d) => run(d, computeTrendPullback(d.candles, { adxMin: g.adxMin }).signals, { ...base, ...V4_PLANS[g.plan] }));
        return { ...g, trades, train: stats(trades, 'train') };
    });

    printHeader(`${key}: V4 settings (chosen on TRAIN only)`);
    scored.forEach((s) => printRow(s.label, s.trades, data.length));

    const eligible = scored.filter((s) => s.train.n >= 100);
    const best = eligible.sort((a, b) => (b.train.avgR ?? -9) - (a.train.avgR ?? -9))[0];
    if (!best) return;

    console.log(`\nSelected on train: ${best.label}`);
    printHeader(`${key}: V4 tuned, test period by asset class`);
    for (const cls of Object.keys(UNIVERSE)) {
        const subset = best.trades.filter((t) => t.cls === cls);
        const t = stats(subset, 'test');
        console.log(cls.padEnd(12), `n=${t.n}`.padEnd(9), `avgR=${num(t.avgR)}`.padEnd(14), `win=${pct(t.winRate)}`.padEnd(10), `PF=${num(t.profitFactor, 2)}`);
    }
}

async function main() {
    const keys = process.argv.slice(2).length ? process.argv.slice(2) : ['1d', '4h', '1h'];
    for (const key of keys) await runFrame(key);
}

main();
