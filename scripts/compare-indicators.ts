// Compares the two indicators on real history.
// Run: npx vite-node scripts/compare-indicators.ts
import { computeDominanceMapper, simulateTrades } from '../lib/indicators/dominance-mapper';
import { computeFlowEngine, simulateRR } from '../lib/indicators/flow-engine';
import { getCandles } from '../lib/market-data';
import type { Timeframe } from '../lib/indicators/timeframes';
import type { DomEvent } from '../lib/indicators/dominance-mapper';
import type { Trade } from '../lib/indicators/types';

const SYMBOLS = ['AAPL', 'MSFT', 'NVDA', 'TSLA', 'AMZN', 'SPY', 'QQQ', 'GC=F', 'SI=F', 'EURUSD=X', 'BTC-USD', 'CL=F'];
const FRAMES: { tf: Timeframe; range: string }[] = [
    { tf: '1h', range: '2y' },
    { tf: '4h', range: '2y' },
    { tf: '1d', range: '10y' },
];
const SYSTEMS = [
    'V2 as designed (its signals + its trade plan)',
    'V3 as written (manages the entry bar)',
    'V3 with the entry-bar bug fixed',
    'V2 signals + V3 trade plan (1.8R, BE 0.8R)',
    'V3 signals + V2 trade plan (DOM range, BE, reversal)',
    'V2 as designed, exits booked at bar close',
    'V3 signals + V2 plan, exits booked at bar close',
] as const;

type Bucket = Record<(typeof SYSTEMS)[number], number[]>;
const newBucket = (): Bucket => Object.fromEntries(SYSTEMS.map((s) => [s, []])) as unknown as Bucket;

const closedR = (trades: Trade[]) => trades.filter((t) => t.r !== null).map((t) => t.r as number);

function describe(rs: number[]) {
    const n = rs.length;
    if (n === 0) return { n, win: '-', avg: '-', sum: '-', t: '-', be: '-' };
    const wins = rs.filter((r) => r > 0).length;
    const losses = rs.filter((r) => r < 0).length;
    const avg = rs.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(rs.reduce((a, b) => a + (b - avg) ** 2, 0) / Math.max(1, n - 1));
    const t = sd > 0 ? avg / (sd / Math.sqrt(n)) : 0;
    return {
        n,
        win: wins + losses ? `${((wins / (wins + losses)) * 100).toFixed(0)}%` : '-',
        avg: avg.toFixed(3),
        sum: rs.reduce((a, b) => a + b, 0).toFixed(1),
        t: t.toFixed(2),
        be: `${(((n - wins - losses) / n) * 100).toFixed(0)}%`,
    };
}

async function main() {
    const byFrame = new Map<Timeframe, Bucket>(FRAMES.map((f) => [f.tf, newBucket()]));
    const all = newBucket();

    for (const symbol of SYMBOLS) {
        for (const { tf, range } of FRAMES) {
            const candles = await getCandles(symbol, tf, range);
            if (!candles || candles.length < 200) {
                console.log(`skip ${symbol} ${tf}`);
                continue;
            }

            const v2 = computeDominanceMapper(candles);
            const v3 = computeFlowEngine(candles);
            const v2doms: DomEvent[] = v2.markers
                .filter((m) => m.kind === 'DOM_BULL' || m.kind === 'DOM_BEAR')
                .map((m) => ({ index: m.index, side: m.kind === 'DOM_BULL' ? 1 : -1 }));

            const results: Trade[][] = [
                v2.trades,
                simulateRR(candles, v3.doms, { rrRatio: 1.8, useBe: true, beRMult: 0.8, manageOnEntryBar: true }),
                v3.trades,
                simulateRR(candles, v2doms, { rrRatio: 1.8, useBe: true, beRMult: 0.8, manageOnEntryBar: false }),
                simulateTrades(candles, v3.doms, 0.35),
                simulateTrades(candles, v2doms, 0.35, true),
                simulateTrades(candles, v3.doms, 0.35, true),
            ];

            results.forEach((trades, k) => {
                const rs = closedR(trades);
                byFrame.get(tf)![SYSTEMS[k]].push(...rs);
                all[SYSTEMS[k]].push(...rs);
            });
        }
        console.log(`done ${symbol}`);
    }

    const print = (title: string, bucket: Bucket) => {
        console.log(`\n=== ${title}`);
        console.log('system'.padEnd(56), 'trades'.padStart(7), 'win%'.padStart(6), 'BE%'.padStart(5), 'avgR'.padStart(8), 'sumR'.padStart(8), 't-stat'.padStart(7));
        SYSTEMS.forEach((s) => {
            const d = describe(bucket[s]);
            console.log(s.padEnd(56), String(d.n).padStart(7), String(d.win).padStart(6), String(d.be).padStart(5), String(d.avg).padStart(8), String(d.sum).padStart(8), String(d.t).padStart(7));
        });
    };

    FRAMES.forEach(({ tf }) => print(`${tf} candles, ${SYMBOLS.length} symbols`, byFrame.get(tf)!));
    print('All timeframes combined', all);
}

main();
