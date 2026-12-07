'use client';

import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Info } from 'lucide-react';
import PositionSizer from '@/components/PositionSizer';
import SignalChart from '@/components/SignalChart';
import { TIMEFRAMES, type Timeframe } from '@/lib/indicators/timeframes';
import type { ChartPayload, Confluence, TimeframeSignal } from '@/lib/indicators/signal-types';
import { cn } from '@/lib/utils';

type Summary = { signals: TimeframeSignal[]; confluence: Confluence };

const REFRESH_MS = 60_000;
const price = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tfLabel = (tf: Timeframe) => TIMEFRAMES.find((t) => t.value === tf)?.label ?? tf;

function useApi<T>(url: string) {
    const [data, setData] = useState<T | null>(null);
    const [error, setError] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const load = () =>
            fetch(url)
                .then((res) => (res.ok ? res.json() : Promise.reject(new Error('failed'))))
                .then((json: T) => {
                    if (!cancelled) {
                        setData(json);
                        setError(false);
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

    return { data, error };
}

const Tile = ({ label, children, tone }: { label: string; children: React.ReactNode; tone?: 'up' | 'down' }) => (
    <div className="rounded-xl bg-white/[0.03] px-4 py-3">
        <div className="text-xs text-gray-500">{label}</div>
        <div className={cn('mt-1 text-sm font-medium text-gray-100', tone === 'up' && 'text-up', tone === 'down' && 'text-down')}>
            {children}
        </div>
    </div>
);

const markerText = (s: TimeframeSignal) => {
    if (!s.lastMarker) return 'None yet';
    const when = s.lastMarker.barsAgo === 0 ? 'this bar' : `${s.lastMarker.barsAgo} bars ago`;
    return `${s.lastMarker.kind === 'UP' ? 'UP' : 'DOWN'} · ${when}`;
};

const SignalsPanel = ({ symbol }: { symbol: string }) => {
    const [timeframe, setTimeframe] = useState<Timeframe>('1h');
    const enc = encodeURIComponent(symbol);
    const summary = useApi<Summary>(`/api/signals?symbol=${enc}`);
    const chart = useApi<ChartPayload>(`/api/signals?symbol=${enc}&tf=${timeframe}`);

    const selected = summary.data?.signals.find((s) => s.timeframe === timeframe) ?? chart.data?.signal;
    const conf = summary.data?.confluence;
    const bullishOverall = conf ? conf.bullish >= conf.bearish : true;

    return (
        <section id="signals" className="surface space-y-5 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="section-title">Signal Engine</h2>
                    <p className="mt-1 text-sm text-gray-500">
                        Dominance Mapper V2 · buy/sell bias on every timeframe
                    </p>
                </div>
                {conf && (
                    <div
                        className={cn(
                            'rounded-xl border px-4 py-2 text-right',
                            bullishOverall ? 'border-teal-400/30 bg-teal-400/[0.06]' : 'border-red-500/30 bg-red-500/[0.06]'
                        )}
                    >
                        <div className={cn('text-sm font-semibold', bullishOverall ? 'text-up' : 'text-down')}>{conf.label}</div>
                        <div className="text-xs text-gray-500">
                            {conf.bullish} bullish · {conf.bearish} bearish of {conf.total} timeframes
                        </div>
                    </div>
                )}
            </div>

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {TIMEFRAMES.map((tf) => {
                    const s = summary.data?.signals.find((x) => x.timeframe === tf.value);
                    const bull = s?.bias === 'bullish';
                    return (
                        <button
                            key={tf.value}
                            onClick={() => setTimeframe(tf.value)}
                            className={cn(
                                'rounded-xl border p-3 text-left transition-colors',
                                timeframe === tf.value ? 'border-teal-400/50 bg-white/[0.06]' : 'border-gray-600 bg-white/[0.02] hover:border-gray-500'
                            )}
                        >
                            <div className="flex items-center justify-between text-xs text-gray-500">
                                <span className="font-semibold text-gray-400">{tf.label}</span>
                                {s?.trade && (
                                    <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-semibold', s.trade.side === 'long' ? 'bg-teal-400/15 text-up' : 'bg-red-500/15 text-down')}>
                                        {s.trade.side === 'long' ? 'LONG' : 'SHORT'}
                                    </span>
                                )}
                            </div>
                            {s ? (
                                <>
                                    <div className={cn('mt-2 flex items-center gap-1 text-sm font-semibold', bull ? 'text-up' : 'text-down')}>
                                        {bull ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
                                        {bull ? 'Buy' : 'Sell'}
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

            <div className="min-h-[440px]">
                {chart.data && chart.data.timeframe === timeframe ? (
                    <SignalChart payload={chart.data} />
                ) : chart.error ? (
                    <div className="flex h-[440px] items-center justify-center rounded-xl bg-white/[0.03] text-sm text-gray-500">
                        Not enough {tfLabel(timeframe)} history for {symbol} to compute signals.
                    </div>
                ) : (
                    <div className="h-[440px] animate-pulse rounded-xl bg-white/[0.04]" />
                )}
            </div>

            {selected && (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <Tile label={`${tfLabel(timeframe)} bias`} tone={selected.bias === 'bullish' ? 'up' : 'down'}>
                        {selected.bias === 'bullish' ? 'Bullish · look for buys' : 'Bearish · look for sells'}
                    </Tile>
                    <Tile label="Trend strength (ADX)">
                        {selected.adx !== null ? selected.adx.toFixed(1) : '—'} · {selected.trending ? 'trending' : 'ranging, bias locked'}
                    </Tile>
                    <Tile label="Last UP/DOWN label">{markerText(selected)}</Tile>
                    <Tile label="Visual target">{price(selected.target)}</Tile>

                    {selected.trade ? (
                        <>
                            <Tile label={selected.trade.isReversal ? 'Open setup (reversal)' : 'Open setup'} tone={selected.trade.side === 'long' ? 'up' : 'down'}>
                                {selected.trade.side === 'long' ? 'Long' : 'Short'} · {selected.trade.barsOpen} bars
                            </Tile>
                            <Tile label="Entry">{price(selected.trade.entry)}</Tile>
                            <Tile label={selected.trade.beMoved ? 'Stop (at break-even)' : 'Stop loss'} tone="down">
                                {price(selected.trade.sl)}
                            </Tile>
                            <Tile label="Take profit" tone="up">
                                {price(selected.trade.tp)}
                            </Tile>
                        </>
                    ) : (
                        <div className="col-span-2 rounded-xl bg-white/[0.03] px-4 py-3 text-sm text-gray-500 md:col-span-4">
                            No open setup on {tfLabel(timeframe)}: waiting for the next dominance (DOM) candle in the direction of the bias.
                        </div>
                    )}

                    <Tile label="Backtest trades">{selected.stats.trades}</Tile>
                    <Tile label="Win rate (excl. break-even)">
                        {selected.stats.winRate === null ? '—' : `${(selected.stats.winRate * 100).toFixed(0)}%`}
                    </Tile>
                    <Tile label="Net result" tone={selected.stats.totalR >= 0 ? 'up' : 'down'}>
                        {selected.stats.totalR >= 0 ? '+' : ''}
                        {selected.stats.totalR.toFixed(2)} R
                    </Tile>
                    <Tile label="Avg per trade">{selected.stats.avgR === null ? '—' : `${selected.stats.avgR.toFixed(2)} R`}</Tile>
                </div>
            )}

            {selected && (
                <PositionSizer
                    key={`${symbol}-${timeframe}-${selected.trade && !selected.trade.beMoved ? selected.trade.entry : 'none'}`}
                    entry={selected.trade && !selected.trade.beMoved ? selected.trade.entry : selected.lastClose}
                    stop={selected.trade && !selected.trade.beMoved ? selected.trade.sl : selected.lastClose * (selected.bias === 'bullish' ? 0.97 : 1.03)}
                    target={selected.trade && !selected.trade.beMoved ? selected.trade.tp : undefined}
                />
            )}

            <div className="flex gap-2 rounded-xl bg-white/[0.03] p-3 text-xs leading-relaxed text-gray-500">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                    Signals come from fixed rules (SuperTrend + ADX bias, EMA-50 pullback labels, dominance candles with
                    entry/stop/target), not a forecast. 1R is the distance from entry to the initial stop; backtests use
                    the loaded history with idealised fills and ignore fees and slippage. Educational use only, not
                    financial advice. The TradingView technical-analysis gauge further down uses a different method (a vote of about 26 indicators) and has its own timeframe selector, so it can disagree with this panel and with other timeframes.
                </p>
            </div>
        </section>
    );
};

export default SignalsPanel;
