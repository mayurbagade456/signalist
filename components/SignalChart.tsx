'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChartPayload } from '@/lib/indicators/signal-types';

const UP = '#0FEDBE';
const DOWN = '#FF495B';
const MUTED = '#8B94AA';
const HEIGHT = 440;
const PAD = { top: 12, right: 66, bottom: 26, left: 8 };
const FUTURE_BARS = 8; // empty space on the right for the plan levels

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

        const { candles, state, trades, supertrend, emaFast, emaTrend, plan, freshSignal, timeframe } = payload;
        const n = candles.length;
        const plotW = width - PAD.left - PAD.right;
        const plotH = HEIGHT - PAD.top - PAD.bottom;
        const slot = plotW / (n + FUTURE_BARS);
        const x = (i: number) => PAD.left + (i + 0.5) * slot;
        const xEnd = x(n - 1 + FUTURE_BARS - 1);

        let min = Math.min(...candles.map((c) => c.l));
        let max = Math.max(...candles.map((c) => c.h));
        const levels = [plan.entry, plan.stop, plan.target, plan.trigger].filter(isNum);
        levels.forEach((p) => {
            min = Math.min(min, p);
            max = Math.max(max, p);
        });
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
            const p = min + ((max - min) * g) / 5;
            const gy = y(p);
            ctx.strokeStyle = 'rgba(255,255,255,0.05)';
            ctx.beginPath();
            ctx.moveTo(PAD.left, gy);
            ctx.lineTo(width - PAD.right, gy);
            ctx.stroke();
            ctx.fillStyle = MUTED;
            ctx.fillText(p.toFixed(p < 10 ? 4 : 2), width - PAD.right + 6, gy);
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

        const line = (values: (number | null)[], color: string, lw = 1.2) => {
            ctx.strokeStyle = color;
            ctx.lineWidth = lw;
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
        };

        line(emaTrend as (number | null)[], 'rgba(255,130,67,0.7)', 1.4);
        line(emaFast as (number | null)[], 'rgba(253,212,88,0.85)');

        // Supertrend, coloured by bias
        for (let i = 1; i < n; i++) {
            if (!isNum(supertrend[i]) || !isNum(supertrend[i - 1])) continue;
            ctx.strokeStyle = state[i] === 1 ? 'rgba(15,237,190,0.4)' : 'rgba(255,73,91,0.4)';
            ctx.lineWidth = 1.2;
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

        const hline = (price: number, x0: number, x1: number, color: string, dash: number[], label?: string) => {
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.3;
            ctx.setLineDash(dash);
            ctx.beginPath();
            ctx.moveTo(x0, y(price));
            ctx.lineTo(x1, y(price));
            ctx.stroke();
            ctx.setLineDash([]);
            if (label) {
                ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
                ctx.fillStyle = color;
                ctx.textAlign = 'right';
                ctx.textBaseline = 'bottom';
                ctx.fillText(label, x1 - 2, y(price) - 2);
            }
        };

        // Past and running trades from the plan engine
        trades.forEach((t) => {
            const running = t.closeIndex === null;
            const x0 = x(Math.max(t.openIndex, 0));
            const x1 = running ? xEnd : x(t.closeIndex as number);
            const alpha = running ? 0.95 : 0.45;
            if (t.tp !== null) hline(t.tp, x0, x1, `rgba(15,237,190,${alpha})`, [5, 3], running ? 'TAKE PROFIT' : undefined);
            hline(t.stop, x0, x1, `rgba(255,73,91,${alpha})`, [5, 3], running ? 'STOP LOSS' : undefined);
            hline(t.entry, x0, x1, `rgba(255,255,255,${alpha})`, [], running ? 'ENTRY' : undefined);

            const arrowX = x(Math.max(t.openIndex, 0));
            ctx.fillStyle = t.side === 1 ? UP : DOWN;
            ctx.beginPath();
            const ay = y(t.entry);
            ctx.moveTo(arrowX - 5, ay + (t.side === 1 ? 4 : -4));
            ctx.lineTo(arrowX, ay + (t.side === 1 ? -4 : 4));
            ctx.lineTo(arrowX + 5, ay + (t.side === 1 ? 4 : -4));
            ctx.closePath();
            ctx.fill();
        });

        // Fresh signal: levels for the trade that starts now
        if (freshSignal && plan.entry !== null && plan.stop !== null && plan.target !== null) {
            const x0 = x(n - 1);
            hline(plan.target, x0, xEnd, 'rgba(15,237,190,0.95)', [5, 3], 'TAKE PROFIT');
            hline(plan.stop, x0, xEnd, 'rgba(255,73,91,0.95)', [5, 3], 'STOP LOSS');
            hline(plan.entry, x0, xEnd, 'rgba(255,255,255,0.9)', [], 'ENTRY');
        }

        // Waiting: where the next entry would trigger
        if (plan.status.startsWith('wait') && plan.trigger !== null) {
            const x0 = x(Math.max(0, n - 12));
            hline(plan.trigger, x0, xEnd, 'rgba(253,212,88,0.95)', [2, 4], plan.side === 'long' ? 'BUY ABOVE' : 'SELL BELOW');
            if (plan.stop !== null) hline(plan.stop, xEnd - 40 * slot, xEnd, 'rgba(255,73,91,0.35)', [2, 4], 'stop would be');
            if (plan.target !== null) hline(plan.target, xEnd - 40 * slot, xEnd, 'rgba(15,237,190,0.35)', [2, 4], 'target would be');
        }

        // Signal candle badge
        const badge = (index: number, side: 1 | -1) => {
            const c = candles[index];
            if (!c) return;
            const label = side === 1 ? 'BUY' : 'SELL';
            ctx.font = '600 9px ui-sans-serif, system-ui, sans-serif';
            const w = ctx.measureText(label).width + 10;
            const by = side === 1 ? y(c.l) + 16 : y(c.h) - 16;
            ctx.fillStyle = side === 1 ? UP : DOWN;
            ctx.beginPath();
            ctx.roundRect(x(index) - w / 2, by - 7.5, w, 15, 4);
            ctx.fill();
            ctx.fillStyle = '#070A12';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, x(index), by);
        };
        trades.forEach((t) => badge(t.signalIndex, t.side));
        if (freshSignal) badge(freshSignal.index, freshSignal.side);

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

    const barIndex = hover !== null ? hover : payload.candles.length - 1;
    const bar = payload.candles[barIndex];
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
                    {payload.state[barIndex] === 1 ? 'Bullish bias' : 'Bearish bias'}
                </span>
                {isNum(adx) && <span>ADX <b className="text-gray-100">{adx.toFixed(0)}</b></span>}
            </div>
            <canvas ref={canvasRef} style={{ width: '100%', height: HEIGHT }} onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gray-500">
                <span><i className="mr-1 inline-block h-0.5 w-4 align-middle" style={{ background: 'rgba(253,212,88,0.85)' }} />21-EMA (pullback line)</span>
                <span><i className="mr-1 inline-block h-0.5 w-4 align-middle" style={{ background: 'rgba(255,130,67,0.7)' }} />200-EMA (long trend)</span>
                <span>Green/red background = bias</span>
            </div>
        </div>
    );
};

export default SignalChart;
