'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { cn, formatMarketValue } from '@/lib/utils';

type Point = { t: number; c: number };
type Series = { points: Point[]; previousClose: number };

const RANGES = [
    { value: '1d', label: '1D' },
    { value: '5d', label: '5D' },
    { value: '1mo', label: '1M' },
    { value: '6mo', label: '6M' },
    { value: '1y', label: '1Y' },
    { value: '5y', label: '5Y' },
] as const;

const W = 1000;
const H = 320;
const PAD_TOP = 16;
const PAD_BOTTOM = 16;

const formatTime = (t: number, range: string) => {
    const date = new Date(t * 1000);
    if (range === '1d') return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    if (range === '5d') return date.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric' });
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const MarketChart = ({
    symbol,
    initialRange = '1d',
    className,
}: {
    symbol: string;
    initialRange?: string;
    className?: string;
}) => {
    const [range, setRange] = useState(initialRange);
    const [series, setSeries] = useState<Series | null>(null);
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
    const [hover, setHover] = useState<number | null>(null);
    const svgRef = useRef<HTMLDivElement>(null);
    const gradientId = useMemo(() => `fill-${symbol.replace(/[^a-z0-9]/gi, '')}`, [symbol]);

    useEffect(() => {
        const controller = new AbortController();
        setStatus('loading');

        fetch(`/api/market/chart?symbol=${encodeURIComponent(symbol)}&range=${range}`, { signal: controller.signal })
            .then((res) => (res.ok ? res.json() : Promise.reject(new Error('No data'))))
            .then((data: Series) => {
                setSeries(data);
                setStatus(data.points.length > 1 ? 'ready' : 'error');
            })
            .catch((err) => {
                if (err.name !== 'AbortError') setStatus('error');
            });

        return () => controller.abort();
    }, [symbol, range]);

    const chart = useMemo(() => {
        if (!series || series.points.length < 2) return null;

        const values = series.points.map((p) => p.c);
        const min = Math.min(...values);
        const max = Math.max(...values);
        const span = max - min || 1;
        const x = (i: number) => (i / (values.length - 1)) * W;
        const y = (v: number) => PAD_TOP + (1 - (v - min) / span) * (H - PAD_TOP - PAD_BOTTOM);

        const line = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
        const area = `${line} L${W},${H} L0,${H} Z`;
        const first = values[0];
        const last = values[values.length - 1];

        return { values, min, max, x, y, line, area, up: last >= first, first, last };
    }, [series]);

    const active = hover !== null && chart ? hover : null;
    const color = chart?.up === false ? '#FF495B' : '#0FEDBE';

    const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!chart || !svgRef.current) return;
        const rect = svgRef.current.getBoundingClientRect();
        const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
        setHover(Math.round(ratio * (chart.values.length - 1)));
    };

    const hoverPoint = active !== null && series ? series.points[active] : null;
    const shownValue = hoverPoint?.c ?? chart?.last;
    const delta = chart && shownValue !== undefined ? shownValue - chart.first : 0;
    const deltaPct = chart && chart.first ? (delta / chart.first) * 100 : 0;

    return (
        <div className={cn('flex flex-col gap-4', className)}>
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-h-[3.25rem]">
                    {chart && shownValue !== undefined && (
                        <>
                            <div className="text-3xl font-semibold tracking-tight text-gray-100">
                                {formatMarketValue(symbol, shownValue)}
                            </div>
                            <div className="mt-0.5 text-sm" style={{ color }}>
                                {delta >= 0 ? '+' : ''}
                                {delta.toFixed(2)} ({deltaPct >= 0 ? '+' : ''}
                                {deltaPct.toFixed(2)}%)
                                <span className="ml-2 text-gray-500">
                                    {hoverPoint ? formatTime(hoverPoint.t, range) : `past ${RANGES.find((r) => r.value === range)?.label}`}
                                </span>
                            </div>
                        </>
                    )}
                </div>

                <div className="flex gap-1 rounded-lg bg-white/5 p-1">
                    {RANGES.map((r) => (
                        <button
                            key={r.value}
                            onClick={() => setRange(r.value)}
                            className={cn(
                                'rounded-md px-3 py-1 text-xs font-medium transition-colors',
                                range === r.value ? 'bg-white/15 text-gray-100' : 'text-gray-500 hover:text-gray-100'
                            )}
                        >
                            {r.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="relative h-[280px] w-full select-none">
                {status === 'loading' && !chart && (
                    <div className="absolute inset-0 animate-pulse rounded-xl bg-white/[0.04]" />
                )}
                {status === 'error' && (
                    <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-500">
                        Chart data is unavailable right now.
                    </div>
                )}

                {chart && (
                    <div
                        ref={svgRef}
                        className={cn('absolute inset-0 transition-opacity', status === 'loading' && 'opacity-40')}
                        onMouseMove={onMove}
                        onMouseLeave={() => setHover(null)}
                    >
                        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-full w-full">
                            <defs>
                                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor={color} stopOpacity="0.35" />
                                    <stop offset="100%" stopColor={color} stopOpacity="0" />
                                </linearGradient>
                            </defs>
                            {[0.25, 0.5, 0.75].map((f) => (
                                <line
                                    key={f}
                                    x1="0"
                                    x2={W}
                                    y1={H * f}
                                    y2={H * f}
                                    stroke="rgba(255,255,255,0.05)"
                                    vectorEffect="non-scaling-stroke"
                                />
                            ))}
                            <path d={chart.area} fill={`url(#${gradientId})`} />
                            <path
                                d={chart.line}
                                fill="none"
                                stroke={color}
                                strokeWidth="2"
                                strokeLinejoin="round"
                                vectorEffect="non-scaling-stroke"
                            />
                        </svg>

                        {active !== null && (
                            <>
                                <div
                                    className="pointer-events-none absolute top-0 h-full w-px bg-white/20"
                                    style={{ left: `${(chart.x(active) / W) * 100}%` }}
                                />
                                <div
                                    className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-gray-900"
                                    style={{
                                        left: `${(chart.x(active) / W) * 100}%`,
                                        top: `${(chart.y(chart.values[active]) / H) * 100}%`,
                                        background: color,
                                    }}
                                />
                            </>
                        )}

                        <div className="pointer-events-none absolute right-0 top-0 flex h-full flex-col justify-between py-1 text-[11px] text-gray-500">
                            <span>{chart.max.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
                            <span>{chart.min.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default MarketChart;
