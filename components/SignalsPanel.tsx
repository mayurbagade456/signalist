'use client';

import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Info, Minus } from 'lucide-react';
import PositionSizer from '@/components/PositionSizer';
import SignalChart from '@/components/SignalChart';
import TradePlanCard from '@/components/TradePlanCard';
import { TIMEFRAMES, type Timeframe } from '@/lib/indicators/timeframes';
import type { ChartPayload, Confluence, TimeframeSignal } from '@/lib/indicators/signal-types';
import { cn } from '@/lib/utils';

type Summary = { signals: TimeframeSignal[]; confluence: Confluence };

const REFRESH_MS = 60_000;
const tfLabel = (tf: Timeframe) => TIMEFRAMES.find((t) => t.value === tf)?.label ?? tf;

function useApi<T>(url: string) {
    const [data, setData] = useState<T | null>(null);
    const [error, setError] = useState(false);
    const [updatedAt, setUpdatedAt] = useState(0);

    useEffect(() => {
        let cancelled = false;
        const load = () =>
            fetch(url)
                .then((res) => (res.ok ? res.json() : Promise.reject(new Error('failed'))))
                .then((json: T) => {
                    if (!cancelled) {
                        setData(json);
                        setError(false);
                        setUpdatedAt(Date.now());
                    }
                })
                .catch(() => {
                    if (!cancelled) setError(true);
                });

        setData(null);
        load();
        const timer = setInterval(load, REFRESH_MS);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [url]);

    return { data, error, updatedAt };
}

const Tile = ({ label, children, tone }: { label: string; children: React.ReactNode; tone?: 'up' | 'down' }) => (
    <div className="rounded-xl bg-white/[0.03] px-4 py-3">
        <div className="text-xs text-gray-500">{label}</div>
        <div className={cn('mt-1 text-sm font-medium text-gray-100', tone === 'up' && 'text-up', tone === 'down' && 'text-down')}>{children}</div>
    </div>
);

const badge = (s: TimeframeSignal) => {
    const status = s.plan.status;
    if (status === 'enter-long') return { text: 'BUY NOW', cls: 'bg-teal-400/20 text-up' };
    if (status === 'enter-short') return { text: 'SELL NOW', cls: 'bg-red-500/20 text-down' };
    if (status === 'open-long') return { text: 'LONG', cls: 'bg-teal-400/15 text-up' };
    if (status === 'open-short') return { text: 'SHORT', cls: 'bg-red-500/15 text-down' };
    return null;
};

const SignalsPanel = ({ symbol }: { symbol: string }) => {
    const [timeframe, setTimeframe] = useState<Timeframe>('4h');
    const enc = encodeURIComponent(symbol);
    const summary = useApi<Summary>(`/api/signals?symbol=${enc}`);
    const chart = useApi<ChartPayload>(`/api/signals?symbol=${enc}&tf=${timeframe}`);

    const selected = summary.data?.signals.find((s) => s.timeframe === timeframe) ?? chart.data?.signal;
    const plan = chart.data && chart.data.timeframe === timeframe ? chart.data.plan : null;
    const conf = summary.data?.confluence;
    const overallTone = conf ? (conf.up > conf.down ? 'up' : conf.down > conf.up ? 'down' : 'flat') : 'flat';

    // Trend on the timeframes above the selected one, so a 1H trade is never read in isolation
    const order = TIMEFRAMES.map((t) => t.value);
    const higher = (summary.data?.signals ?? []).filter((s) => order.indexOf(s.timeframe) > order.indexOf(timeframe));
    const against = plan?.side ? higher.filter((s) => s.trend === (plan.side === 'long' ? -1 : 1)) : [];
    const context =
        higher.length > 0
            ? {
                  text:
                      higher.map((s) => `${tfLabel(s.timeframe)} ${s.trend === 1 ? 'up' : s.trend === -1 ? 'down' : 'mixed'}`).join(' · ') +
                      (against.length > 0
                          ? `. This ${plan?.side === 'long' ? 'buy' : 'sell'} goes against the ${against.map((s) => tfLabel(s.timeframe)).join(' and ')} trend. Our tests did not show that agreeing with bigger timeframes improves results, but counter-trend trades are harder to hold, so consider a smaller size.`
                          : '.'),
                  against: against.length > 0,
              }
            : null;

    // Position sizer defaults: the live trade levels, or the trigger and stop of the next entry
    const sizer =
        plan && plan.stop !== null
            ? { entry: plan.entry ?? plan.trigger ?? (selected?.lastClose as number), stop: plan.stop, target: plan.target ?? undefined }
            : selected
              ? { entry: selected.lastClose, stop: selected.lastClose * (selected.trend === -1 ? 1.03 : 0.97), target: undefined }
              : null;

    return (
        <section id="signals" className="surface space-y-5 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="section-title">Signal Engine &amp; trade plan</h2>
                    <p className="mt-1 text-sm text-gray-500">Pick a timeframe: the plan below tells you when to enter, where to put the stop and the target.</p>
                </div>
                {conf && (
                    <div className={cn('rounded-xl border px-4 py-2 text-right', overallTone === 'up' ? 'border-teal-400/30 bg-teal-400/[0.06]' : overallTone === 'down' ? 'border-red-500/30 bg-red-500/[0.06]' : 'border-white/10 bg-white/[0.04]')}>
                        <div className={cn('text-sm font-semibold', overallTone === 'up' ? 'text-up' : overallTone === 'down' ? 'text-down' : 'text-gray-100')}>{conf.label}</div>
                        <div className="text-xs text-gray-500">
                            Trend on {conf.total} timeframes: {conf.up} up · {conf.down} down · {conf.mixed} mixed
                        </div>
                    </div>
                )}
            </div>

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {TIMEFRAMES.map((tf) => {
                    const s = summary.data?.signals.find((x) => x.timeframe === tf.value);
                    const b = s ? badge(s) : null;
                    const trendText = s ? (s.trend === 1 ? 'Up trend' : s.trend === -1 ? 'Down trend' : 'Mixed trend') : '';
                    return (
                        <button
                            key={tf.value}
                            onClick={() => setTimeframe(tf.value)}
                            className={cn('rounded-xl border p-3 text-left transition-colors', timeframe === tf.value ? 'border-teal-400/50 bg-white/[0.06]' : 'border-gray-600 bg-white/[0.02] hover:border-gray-500')}
                        >
                            <div className="flex items-center justify-between text-xs text-gray-500">
                                <span className="font-semibold text-gray-400">{tf.label}</span>
                                {b && <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-bold', b.cls)}>{b.text}</span>}
                            </div>
                            {s ? (
                                <>
                                    <div className={cn('mt-2 flex items-center gap-1 text-sm font-semibold', s.trend === 1 ? 'text-up' : s.trend === -1 ? 'text-down' : 'text-gray-400')}>
                                        {s.trend === 1 ? <ArrowUp className="h-4 w-4" /> : s.trend === -1 ? <ArrowDown className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
                                        {trendText}
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-gray-500">
                                        {s.trending ? 'Trending' : 'Ranging'}
                                        {s.adx !== null && ` · ADX ${s.adx.toFixed(0)}`}
                                    </div>
                                </>
                            ) : (
                                <div className="mt-2 h-9 animate-pulse rounded bg-white/5" />
                            )}
                        </button>
                    );
                })}
            </div>

            {plan ? <TradePlanCard plan={plan} updatedAt={chart.updatedAt} tfLabel={tfLabel(timeframe)} stats={selected?.stats} context={context} /> : !chart.error && <div className="h-64 animate-pulse rounded-2xl bg-white/[0.04]" />}

            <div className="min-h-[440px]">
                {chart.data && chart.data.timeframe === timeframe ? (
                    <SignalChart payload={chart.data} />
                ) : chart.error ? (
                    <div className="flex h-[440px] items-center justify-center rounded-xl bg-white/[0.03] text-sm text-gray-500">
                        Not enough {tfLabel(timeframe)} history for {symbol} to compute a plan.
                    </div>
                ) : (
                    <div className="h-[440px] animate-pulse rounded-xl bg-white/[0.04]" />
                )}
            </div>

            {selected && (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <Tile label={`${tfLabel(timeframe)} replay: trades`}>{selected.stats.trades}</Tile>
                    <Tile label="Win rate">{selected.stats.winRate === null ? '—' : `${(selected.stats.winRate * 100).toFixed(0)}%`}</Tile>
                    <Tile label="Average per trade" tone={(selected.stats.avgR ?? 0) >= 0 ? 'up' : 'down'}>
                        {selected.stats.avgR === null ? '—' : `${selected.stats.avgR >= 0 ? '+' : ''}${selected.stats.avgR.toFixed(2)} R`}
                    </Tile>
                    <Tile label="Net result" tone={selected.stats.totalR >= 0 ? 'up' : 'down'}>
                        {selected.stats.totalR >= 0 ? '+' : ''}
                        {selected.stats.totalR.toFixed(1)} R
                    </Tile>
                </div>
            )}

            {sizer && <PositionSizer key={`${symbol}-${timeframe}-${sizer.entry.toFixed(4)}-${sizer.stop.toFixed(4)}`} entry={sizer.entry} stop={sizer.stop} target={sizer.target} />}

            <div className="flex gap-2 rounded-xl bg-white/[0.03] p-3 text-xs leading-relaxed text-gray-500">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                    Plans use closed candles only and are rebuilt every minute. 1R is the distance from entry to the stop. The replay
                    runs the same rules over the loaded history with 6 bps round-trip costs and next-candle entries; past results do
                    not guarantee future ones. The TradingView gauge further down uses a different method and can disagree. Educational
                    use only, not financial advice.
                </p>
            </div>
        </section>
    );
};

export default SignalsPanel;
