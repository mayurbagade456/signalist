'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChartPayload } from '@/lib/indicators/signal-types';

const UP = '#0FEDBE';
const DOWN = '#FF495B';
const MUTED = '#8B94AA';
const HEIGHT = 440;
const PAD = { top: 12, right: 66, bottom: 26, left: 8 };
const FUTURE_BARS = 6; // empty space on the right for the projected target

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const formatTick = (t: number, daily: boolean) => {
    const d = new Date(t * 1000);
    return daily
        ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })
        : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

const SignalChart = ({ payload }: { payload: ChartPayload }) => {
    const wrapRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [width, setWidth] = useState(0);
    const [hover, setHover] = useState<number | null>(null);

    useEffect(() => {
        const el = wrapRef.current;
        if (!el) return;
        const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    const draw = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas || width === 0) return;

        const dpr = window.devicePixelRatio || 1;
        canvas.width = width * dpr;
        canvas.height = HEIGHT * dpr;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, width, HEIGHT);

        const { candles, state, markers, trades, target, supertrend, pullEma, timeframe } = payload;
        const n = candles.length;
        const plotW = width - PAD.left - PAD.right;
        const plotH = HEIGHT - PAD.top - PAD.bottom;
        const slot = plotW / (n + FUTURE_BARS);
        const x = (i: number) => PAD.left + (i + 0.5) * slot;

        const lows = candles.map((c) => c.l);
        const highs = candles.map((c) => c.h);
        let min = Math.min(...lows);
        let max = Math.max(...highs);
        const open = trades.find((t) => t.outcome === 'open');
        if (open) {
            min = Math.min(min, open.sl, open.tp);
            max = Math.max(max, open.sl, open.tp);
        }
        const pad = (max - min) * 0.06 || 1;
        min -= pad;
        max += pad;
        const y = (price: number) => PAD.top + (1 - (price - min) / (max - min)) * plotH;

        // Background tint by bias
        let runStart = 0;
        for (let i = 1; i <= n; i++) {
            if (i === n || state[i] !== state[runStart]) {
                ctx.fillStyle = state[runStart] === 1 ? 'rgba(15,237,190,0.05)' : 'rgba(255,73,91,0.05)';
                ctx.fillRect(PAD.left + runStart * slot, PAD.top, (i - runStart) * slot, plotH);
                runStart = i;
            }
        }

        // Grid and price axis
        ctx.font = '11px ui-sans-serif, system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        for (let g = 0; g <= 5; g++) {
            const price = min + ((max - min) * g) / 5;
            const gy = y(price);
            ctx.strokeStyle = 'rgba(255,255,255,0.05)';
            ctx.beginPath();
            ctx.moveTo(PAD.left, gy);
            ctx.lineTo(width - PAD.right, gy);
            ctx.stroke();
            ctx.fillStyle = MUTED;
            ctx.fillText(price.toFixed(price < 10 ? 3 : 2), width - PAD.right + 6, gy);
        }

        // Time axis
        const daily = timeframe === '1d' || timeframe === '1wk';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = MUTED;
        const ticks = Math.max(2, Math.floor(plotW / 150));
        for (let k = 0; k < ticks; k++) {
            const i = Math.round(((n - 1) * k) / (ticks - 1));
            ctx.fillText(formatTick(candles[i].t, daily), Math.min(Math.max(x(i), 50), width - PAD.right - 40), HEIGHT - PAD.bottom + 8);
        }

        const line = (values: (number | null)[], color: string, dash: number[] = [], lw = 1.2) => {
            ctx.strokeStyle = color;
            ctx.lineWidth = lw;
            ctx.setLineDash(dash);
            ctx.beginPath();
            let drawing = false;
            values.forEach((v, i) => {
                if (!isNum(v)) {
                    drawing = false;
                    return;
                }
                if (drawing) ctx.lineTo(x(i), y(v));
                else ctx.moveTo(x(i), y(v));
                drawing = true;
            });
            ctx.stroke();
            ctx.setLineDash([]);
        };

        line(pullEma as (number | null)[], 'rgba(253,212,88,0.7)');

        // Supertrend, coloured by the side it is currently on
        for (let i = 1; i < n; i++) {
            if (!isNum(supertrend[i]) || !isNum(supertrend[i - 1])) continue;
            ctx.strokeStyle = state[i] === 1 ? 'rgba(15,237,190,0.55)' : 'rgba(255,73,91,0.55)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(x(i - 1), y(supertrend[i - 1]));
            ctx.lineTo(x(i), y(supertrend[i]));
            ctx.stroke();
        }

        // Candles
        const bodyW = Math.max(1, slot * 0.68);
        candles.forEach((c, i) => {
            const color = c.c >= c.o ? UP : DOWN;
            ctx.strokeStyle = color;
            ctx.fillStyle = color;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x(i), y(c.h));
            ctx.lineTo(x(i), y(c.l));
            ctx.stroke();
            const top = y(Math.max(c.o, c.c));
            ctx.fillRect(x(i) - bodyW / 2, top, bodyW, Math.max(1, y(Math.min(c.o, c.c)) - top));
        });

        // Trade levels
        trades.forEach((t) => {
            const x0 = x(Math.max(t.openIndex, 0));
            const x1 = x(t.closeIndex ?? n - 1 + FUTURE_BARS - 1);
            const level = (price: number, color: string, dash: number[]) => {
                ctx.strokeStyle = color;
                ctx.lineWidth = 1.2;
                ctx.setLineDash(dash);
                ctx.beginPath();
                ctx.moveTo(x0, y(price));
                ctx.lineTo(x1, y(price));
                ctx.stroke();
                ctx.setLineDash([]);
            };
            level(t.tp, 'rgba(15,237,190,0.9)', [5, 3]);
            level(t.initialSl, 'rgba(255,73,91,0.9)', [5, 3]);
            level(t.entry, 'rgba(255,255,255,0.7)', []);
        });
        if (open) {
            ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            const tagX = x(n - 1 + FUTURE_BARS - 1) + 4;
            ctx.fillStyle = UP;
            ctx.fillText('TP', Math.min(tagX, width - PAD.right - 16), y(open.tp) - 7);
            ctx.fillStyle = DOWN;
            ctx.fillText('SL', Math.min(tagX, width - PAD.right - 16), y(open.initialSl) + 7);
        }

        // Target projection (visual, like the script)
        if (isNum(target.now)) {
            ctx.strokeStyle = 'rgba(253,212,88,0.9)';
            ctx.setLineDash([2, 4]);
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(x(n - 1), y(target.now));
            ctx.lineTo(width - PAD.right, y(target.now));
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // Signal markers
        ctx.font = '600 9px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        markers.forEach((m) => {
            const c = candles[m.index];
            if (!c) return;
            const bull = m.kind === 'UP' || m.kind === 'DOM_BULL';
            const isDom = m.kind.startsWith('DOM');
            const away = bull ? 1 : -1; // direction pointing away from the candle
            const apex = (bull ? y(c.l) : y(c.h)) - away * -4;
            const base = apex + away * (isDom ? 5 : 7);
            const half = isDom ? 3 : 4;
            const color = bull ? UP : DOWN;

            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(x(m.index), apex);
            ctx.lineTo(x(m.index) - half, base);
            ctx.lineTo(x(m.index) + half, base);
            ctx.closePath();
            ctx.fill();

            ctx.textBaseline = 'middle';
            if (isDom) {
                ctx.fillText('DOM', x(m.index), base + away * 8);
            } else {
                const label = bull ? 'UP' : 'DOWN';
                const w = ctx.measureText(label).width + 10;
                const ly = base + away * 10;
                ctx.beginPath();
                ctx.roundRect(x(m.index) - w / 2, ly - 7.5, w, 15, 4);
                ctx.fill();
                ctx.fillStyle = '#070A12';
                ctx.fillText(label, x(m.index), ly);
            }
        });
        // Crosshair
        if (hover !== null && candles[hover]) {
            ctx.strokeStyle = 'rgba(255,255,255,0.25)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x(hover), PAD.top);
            ctx.lineTo(x(hover), PAD.top + plotH);
            ctx.stroke();
        }
    }, [payload, width, hover]);

    useEffect(() => {
        draw();
    }, [draw]);

    const onMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const n = payload.candles.length;
        const slot = (width - PAD.left - PAD.right) / (n + FUTURE_BARS);
        const i = Math.floor((e.clientX - rect.left - PAD.left) / slot);
        setHover(i >= 0 && i < n ? i : null);
    };

    const bar = hover !== null ? payload.candles[hover] : payload.candles[payload.candles.length - 1];
    const barIndex = hover !== null ? hover : payload.candles.length - 1;
    const adx = payload.adx[barIndex];
    const daily = payload.timeframe === '1d' || payload.timeframe === '1wk';

    return (
        <div ref={wrapRef} className="relative w-full">
            <div className="pointer-events-none absolute left-3 top-2 z-10 flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-gray-900/70 px-3 py-1.5 text-xs text-gray-400 backdrop-blur">
                <span>{formatTick(bar.t, daily)}</span>
                <span>O <b className="text-gray-100">{bar.o.toFixed(2)}</b></span>
                <span>H <b className="text-gray-100">{bar.h.toFixed(2)}</b></span>
                <span>L <b className="text-gray-100">{bar.l.toFixed(2)}</b></span>
                <span>C <b className="text-gray-100">{bar.c.toFixed(2)}</b></span>
                <span style={{ color: payload.state[barIndex] === 1 ? UP : DOWN }}>
                    {payload.state[barIndex] === 1 ? 'Bullish' : 'Bearish'}
                </span>
                {isNum(adx) && <span>ADX <b className="text-gray-100">{adx.toFixed(0)}</b></span>}
            </div>
            <canvas
                ref={canvasRef}
                style={{ width: '100%', height: HEIGHT }}
                onMouseMove={onMove}
                onMouseLeave={() => setHover(null)}
            />
        </div>
    );
};

export default SignalChart;
