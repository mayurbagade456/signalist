// Replays the trade plan "as of" a past moment and shows what price did afterwards.
// Run: npx vite-node scripts/replay-plan.ts GC=F 2026-12-07T07:30:00Z
import { buildTradePlan, dropFormingCandle, runPlanEngine } from '../lib/indicators/plan-engine';
import { TIMEFRAMES } from '../lib/indicators/timeframes';
import { getCandles } from '../lib/market-data';

const symbol = process.argv[2] ?? 'GC=F';
const asOf = Date.parse(process.argv[3] ?? '2026-12-07T07:30:00Z') / 1000;

async function main() {
    console.log(`Replay of ${symbol} as of ${new Date(asOf * 1000).toISOString()}\n`);

    for (const tf of TIMEFRAMES.filter((t) => ['15m', '1h', '4h', '1d'].includes(t.value))) {
        const all = await getCandles(symbol, tf.value);
        if (!all) continue;

        const known = all.filter((c) => c.t <= asOf);
        const after = all.filter((c) => c.t > asOf);
        if (known.length < 250) continue;

        const closed = dropFormingCandle(known, tf.value, asOf);
        const engine = runPlanEngine(closed, tf.value);
        const plan = buildTradePlan({ timeframe: tf.value, full: known, closedCount: closed.length, engine, events: [], blackout: false });
        const px = known[known.length - 1].c;

        console.log(`--- ${tf.label}: ${plan.status} | ${plan.headline}`);
        console.log(`    price then ${px.toFixed(1)}  entry ${plan.entry?.toFixed(1) ?? '-'}  trigger ${plan.trigger?.toFixed(1) ?? '-'}  stop ${plan.stop?.toFixed(1) ?? '-'}  target ${plan.target?.toFixed(1) ?? '-'}`);

        // What happened next: for open/entry plans follow the trade, for waiting plans watch for the trigger
        const side = plan.side === 'long' ? 1 : plan.side === 'short' ? -1 : 0;
        let outcome = 'no active plan, nothing to judge';
        if (side !== 0 && after.length) {
            const trig = plan.status.startsWith('wait') ? plan.trigger : null;
            let entryPx = plan.entry;
            let started = !trig;
            let startIdx = 0;
            if (trig !== null) {
                const k = after.findIndex((c) => (side === 1 ? c.c > trig : c.c < trig));
                if (k >= 0 && k + 1 < after.length) {
                    started = true;
                    startIdx = k + 1;
                    entryPx = after[k + 1].o;
                } else outcome = 'trigger never closed beyond, so the plan correctly stayed out';
            }
            if (started && entryPx !== null && plan.stop !== null && plan.target !== null) {
                const risk = side * (entryPx - plan.stop);
                const tp = entryPx + side * 2 * risk;
                outcome = `entered at ${entryPx.toFixed(1)}, still open at the last candle`;
                for (let j = startIdx; j < after.length; j++) {
                    const c = after[j];
                    if (side === 1 ? c.l <= plan.stop : c.h >= plan.stop) { outcome = `STOP HIT (-1R) at ${new Date(c.t * 1000).toISOString()}`; break; }
                    if (side === 1 ? c.h >= tp : c.l <= tp) { outcome = `TARGET HIT (+2R) at ${new Date(c.t * 1000).toISOString()}`; break; }
                }
                const last = after[after.length - 1].c;
                outcome += ` | price now ${last.toFixed(1)} (${((side * (last - entryPx)) / risk).toFixed(2)}R from entry)`;
            }
        }
        const hi = after.length ? Math.max(...after.map((c) => c.h)) : px;
        const lo = after.length ? Math.min(...after.map((c) => c.l)) : px;
        console.log(`    after: ${after.length} candles, range ${lo.toFixed(1)} to ${hi.toFixed(1)}, last ${after.length ? after[after.length - 1].c.toFixed(1) : '-'}`);
        console.log(`    result: ${outcome}\n`);
    }
}

main();
