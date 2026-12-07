// Tests candidate intraday rules (1H / 4H) with a train / test split on 66 instruments.
// Run: npx vite-node scripts/intraday-research.ts [1h|4h ...]
import fs from 'node:fs';
import path from 'node:path';
import { runBacktest, summarizeBacktest, type BtPlan, type BtSignal, type BtTrade } from '../lib/indicators/backtest';
import { computeTrendPullback } from '../lib/indicators/trend-pullback';
import { atr, ema } from '../lib/indicators/ta';
import { bollingerWidth, higherTimeframeTrend, highest, inLiquidSession, lowest, percentRank, rsi, type AssetClass } from '../lib/indicators/intraday-filters';
import { randomTrendSignals } from '../lib/indicators/signal-adapters';
import { getCandles } from '../lib/market-data';
import type { Timeframe } from '../lib/indicators/timeframes';
import type { Candle, Side } from '../lib/indicators/types';

const UNIVERSE: Record<AssetClass, string[]> = {
    stock: ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'META', 'TSLA', 'NFLX', 'AMD', 'INTC', 'ORCL', 'CRM', 'ADBE', 'JPM', 'BAC', 'GS', 'V', 'MA', 'WMT', 'COST', 'HD', 'MCD', 'NKE', 'KO', 'PEP', 'PG', 'JNJ', 'PFE', 'UNH', 'LLY', 'XOM', 'CVX', 'COP', 'BA', 'CAT', 'GE', 'DIS', 'T', 'VZ'],
    etf: ['SPY', 'QQQ', 'IWM', 'DIA', 'XLF', 'XLE', 'XLK', 'GLD', 'SLV', 'TLT', 'EEM'],
    commodity: ['GC=F', 'SI=F', 'CL=F', 'NG=F', 'HG=F'],
    forex: ['EURUSD=X', 'GBPUSD=X', 'JPY=X', 'AUDUSD=X', 'USDCAD=X', 'INR=X'],
    crypto: ['BTC-USD', 'ETH-USD', 'SOL-USD', 'XRP-USD', 'DOGE-USD'],
};

// Per-side cost in basis points: what liquid instruments realistically cost (spread + slippage)
const COST_BPS: Record<AssetClass, number> = { stock: 3, etf: 2, commodity: 3, forex: 1, crypto: 6 };
const FRAMES: Record<string, { tf: Timeframe; maxBars: number }> = { '1h': { tf: '1h', maxBars: 72 }, '4h': { tf: '4h', maxBars: 60 } };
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

type Data = { symbol: string; cls: AssetClass; candles: Candle[]; daily: Candle[]; htf: number[]; atr: number[]; ema200: number[] };
type Tagged = BtTrade & { symbol: string; cls: AssetClass; split: 'train' | 'test' };

const PLANS: Record<string, (maxBars: number, cost: number) => BtPlan> = {
    'target 1R': (maxBars, costBps) => ({ rr: 1, beAtR: null, trail: null, maxBars, costBps }),
    'target 1.5R': (maxBars, costBps) => ({ rr: 1.5, beAtR: null, trail: null, maxBars, costBps }),
    'target 2R': (maxBars, costBps) => ({ rr: 2, beAtR: null, trail: null, maxBars, costBps }),
    'trail 2.5 ATR': (maxBars, costBps) => ({ rr: null, beAtR: null, trail: { activateR: 1, atrMult: 2.5 }, maxBars, costBps }),
};

const atrStop = (d: Data, i: number, side: Side, mult: number) => d.candles[i].c - side * mult * d.atr[i];

type Candidate = { name: string; signals: (d: Data) => BtSignal[] };

const sessionOk = (d: Data, s: BtSignal) => {
    const next = d.candles[s.index + 1];
    return !!next && inLiquidSession(d.cls, next.t);
};
const htfOk = (d: Data, s: BtSignal) => d.htf[s.index] === s.side;
const atrRank = (d: Data, i: number) => percentRank(d.atr, i, 100);

const v4 = (d: Data) => computeTrendPullback(d.candles).signals;

function breakouts(d: Data, squeeze: boolean): BtSignal[] {
    const c = d.candles.map((x) => x.c);
    const hi = d.candles.map((x) => x.h);
    const lo = d.candles.map((x) => x.l);
    const width = bollingerWidth(c, 20);
    const out: BtSignal[] = [];
    for (let i = 220; i < d.candles.length; i++) {
        if (!(d.atr[i] > 0) || d.htf[i] === 0) continue;
        if (squeeze) {
            const recentSqueeze = [1, 2, 3].some((k) => percentRank(width, i - k, 100) <= 0.2);
            if (!recentSqueeze) continue;
        }
        const side = d.htf[i] as Side;
        if (side === 1 && c[i] > highest(hi, i, 20)) out.push({ index: i, side, stop: atrStop(d, i, side, 1.5) });
        if (side === -1 && c[i] < lowest(lo, i, 20)) out.push({ index: i, side, stop: atrStop(d, i, side, 1.5) });
    }
    return out;
}

function rsiPullbacks(d: Data): BtSignal[] {
    const c = d.candles.map((x) => x.c);
    const r = rsi(c, 2);
    const e50 = ema(c, 50);
    const out: BtSignal[] = [];
    for (let i = 220; i < d.candles.length; i++) {
        if (!(d.atr[i] > 0) || d.htf[i] === 0) continue;
        if (d.htf[i] === 1 && r[i] < 10 && c[i] > e50[i] * 0.97) out.push({ index: i, side: 1, stop: atrStop(d, i, 1, 1.5) });
        if (d.htf[i] === -1 && r[i] > 90 && c[i] < e50[i] * 1.03) out.push({ index: i, side: -1, stop: atrStop(d, i, -1, 1.5) });
    }
    return out;
}

const CANDIDATES: Candidate[] = [
    { name: 'Random with 200-EMA trend (null)', signals: (d) => [1, 2].flatMap((seed) => randomTrendSignals(d.candles, d.ema200, d.atr, 0.02, seed)) },
    {
        name: 'Random with DAILY trend (null)',
        signals: (d) => [1, 2].flatMap((seed) => randomTrendSignals(d.candles, d.ema200, d.atr, 0.02, seed)).filter((s) => htfOk(d, s)),
    },
    { name: 'V4 trend pullback', signals: v4 },
    { name: 'V4 + daily trend agrees', signals: (d) => v4(d).filter((s) => htfOk(d, s)) },
    { name: 'V4 + liquid session', signals: (d) => v4(d).filter((s) => sessionOk(d, s)) },
    { name: 'V4 + daily trend + session', signals: (d) => v4(d).filter((s) => htfOk(d, s) && sessionOk(d, s)) },
    { name: 'V4 + calm volatility (ATR rank < 70%)', signals: (d) => v4(d).filter((s) => atrRank(d, s.index) < 0.7) },
    { name: 'V4 + not extreme volatility (< 90%)', signals: (d) => v4(d).filter((s) => atrRank(d, s.index) < 0.9) },
    { name: 'V4 + elevated volatility (ATR rank >= 50%)', signals: (d) => v4(d).filter((s) => atrRank(d, s.index) >= 0.5) },
    { name: 'Donchian-20 breakout + daily trend', signals: (d) => breakouts(d, false) },
    { name: 'Squeeze breakout + daily trend', signals: (d) => breakouts(d, true) },
    { name: 'RSI(2) pullback + daily trend', signals: rsiPullbacks },
    { name: 'RSI(2) pullback + daily trend + session', signals: (d) => rsiPullbacks(d).filter((s) => sessionOk(d, s)) },
];

const fmt = (v: number | null, d = 3) => (v === null ? '-' : v.toFixed(d));
const pct = (v: number | null) => (v === null ? '-' : `${(v * 100).toFixed(0)}%`);

async function runFrame(key: string) {
    const frame = FRAMES[key];
    const data: Data[] = [];
    for (const [cls, symbols] of Object.entries(UNIVERSE) as [AssetClass, string[]][]) {
        for (const symbol of symbols) {
            const candles = await load(symbol, frame.tf, '2y');
            const daily = await load(symbol, '1d', '10y');
            if (!candles || !daily || candles.length < 600) continue;
            const v = computeTrendPullback(candles);
            data.push({
                symbol,
                cls,
                candles,
                daily,
                htf: higherTimeframeTrend(candles, daily),
                atr: atr(candles.map((x) => x.h), candles.map((x) => x.l), candles.map((x) => x.c), 14),
                ema200: v.emaTrend,
            });
        }
    }
    console.log(`\n##### ${key}: ${data.length} instruments`);
    console.log('candidate'.padEnd(42), 'plan (chosen on train)'.padEnd(16), '| TRAIN n  avgR | TEST n   win   avgR     PF      t   symbols+');

    for (const cand of CANDIDATES) {
        const signalsBySymbol = data.map((d) => ({ d, signals: cand.signals(d) }));
        let best: { plan: string; trades: Tagged[]; trainAvg: number; trainN: number } | null = null;

        for (const [planName, make] of Object.entries(PLANS)) {
            const trades: Tagged[] = signalsBySymbol.flatMap(({ d, signals }) =>
                runBacktest(d.candles, signals, make(frame.maxBars, COST_BPS[d.cls]), d.atr).map((t) => ({
                    ...t,
                    symbol: d.symbol,
                    cls: d.cls,
                    split: t.openIndex / d.candles.length < TRAIN_SHARE ? ('train' as const) : ('test' as const),
                }))
            );
            const train = summarizeBacktest(trades.filter((t) => t.split === 'train').map((t) => t.r));
            if (train.n >= 60 && (best === null || (train.avgR ?? -9) > best.trainAvg)) best = { plan: planName, trades, trainAvg: train.avgR ?? -9, trainN: train.n };
        }
        if (!best) {
            console.log(cand.name.padEnd(42), 'too few trades');
            continue;
        }

        const test = summarizeBacktest(best.trades.filter((t) => t.split === 'test').map((t) => t.r));
        const per = new Map<string, number>();
        best.trades.filter((t) => t.split === 'test').forEach((t) => per.set(t.symbol, (per.get(t.symbol) ?? 0) + t.r));
        const positive = [...per.values()].filter((v) => v > 0).length;

        console.log(
            cand.name.padEnd(42),
            best.plan.padEnd(16),
            `| ${String(best.trainN).padStart(5)} ${fmt(best.trainAvg).padStart(6)} |`,
            String(test.n).padStart(6),
            pct(test.winRate).padStart(5),
            fmt(test.avgR).padStart(7),
            fmt(test.profitFactor, 2).padStart(6),
            fmt(test.tStat, 2).padStart(6),
            `  ${positive}/${per.size}`
        );
    }
}

async function loadFrame(key: string): Promise<Data[]> {
    const frame = FRAMES[key];
    const data: Data[] = [];
    for (const [cls, symbols] of Object.entries(UNIVERSE) as [AssetClass, string[]][]) {
        for (const symbol of symbols) {
            const candles = await load(symbol, frame.tf, '2y');
            const daily = await load(symbol, '1d', '10y');
            if (!candles || !daily || candles.length < 600) continue;
            data.push({
                symbol,
                cls,
                candles,
                daily,
                htf: higherTimeframeTrend(candles, daily),
                atr: atr(candles.map((x) => x.h), candles.map((x) => x.l), candles.map((x) => x.c), 14),
                ema200: computeTrendPullback(candles).emaTrend,
            });
        }
    }
    return data;
}

// How stable is "V4 when ATR rank >= threshold" on 4H? Prints train and test side by side for neighbouring settings.
async function robust() {
    const key = '4h';
    const frame = FRAMES[key];
    const data = await loadFrame(key);
    const run = (minRank: number, plan: string, filter?: (d: Data) => boolean, split: [number, number] = [0, 1]) => {
        const trades = data.filter((d) => !filter || filter(d)).flatMap((d) => {
            const signals = v4(d).filter((s) => atrRank(d, s.index) >= minRank);
            return runBacktest(d.candles, signals, PLANS[plan](frame.maxBars, COST_BPS[d.cls]), d.atr)
                .filter((t) => t.openIndex / d.candles.length >= split[0] && t.openIndex / d.candles.length < split[1])
                .map((t) => t.r);
        });
        return summarizeBacktest(trades);
    };
    const line = (label: string, s: ReturnType<typeof summarizeBacktest>) =>
        console.log(label.padEnd(34), `n=${String(s.n).padStart(4)}`, `win=${pct(s.winRate).padStart(4)}`, `avgR=${fmt(s.avgR).padStart(7)}`, `PF=${fmt(s.profitFactor, 2).padStart(5)}`, `t=${fmt(s.tStat, 2).padStart(6)}`);

    console.log('\n--- threshold x plan, TRAIN (0-60%) vs TEST (60-100%)');
    for (const minRank of [0.3, 0.4, 0.5, 0.6, 0.7]) {
        for (const plan of ['target 1.5R', 'target 2R', 'trail 2.5 ATR']) {
            line(`rank>=${minRank} ${plan} TRAIN`, run(minRank, plan, undefined, [0, 0.6]));
            line(`rank>=${minRank} ${plan} TEST`, run(minRank, plan, undefined, [0.6, 1]));
        }
    }

    console.log('\n--- rank>=0.5, target 2R: time slices (fifths of each history)');
    for (let k = 0; k < 5; k++) line(`slice ${k + 1}/5`, run(0.5, 'target 2R', undefined, [k / 5, (k + 1) / 5]));

    console.log('\n--- rank>=0.5, target 2R: by asset class (all time)');
    for (const cls of Object.keys(UNIVERSE) as AssetClass[]) line(cls, run(0.5, 'target 2R', (d) => d.cls === cls));

    console.log('\n--- same rule with 3x the costs (stress test)');
    const stressed = data.flatMap((d) => {
        const signals = v4(d).filter((s) => atrRank(d, s.index) >= 0.5);
        return runBacktest(d.candles, signals, PLANS['target 2R'](frame.maxBars, COST_BPS[d.cls] * 3), d.atr).map((t) => t.r);
    });
    line('all time, costs x3', summarizeBacktest(stressed));
}
async function main() {
    if (process.argv.includes('robust')) return robust();
    const keys = process.argv.slice(2).filter((a) => a in FRAMES).length ? process.argv.slice(2).filter((a) => a in FRAMES) : ['1h', '4h'];
    for (const key of keys) await runFrame(key);
}

main();
