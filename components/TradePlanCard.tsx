'use client';

import { AlertTriangle, CheckCircle2, Circle, Clock, ShieldCheck, XCircle } from 'lucide-react';
import type { PlanStats, TradePlan } from '@/lib/indicators/plan-types';
import { cn } from '@/lib/utils';

const fmt = (p: number) => p.toLocaleString('en-US', { maximumFractionDigits: p >= 100 ? 2 : p >= 10 ? 3 : 5 });

const tone = (plan: TradePlan) => {
    if (plan.status === 'enter-long' || plan.status === 'open-long') return { chip: 'bg-teal-400/15 text-up border-teal-400/30', word: plan.status === 'enter-long' ? 'BUY NOW' : 'LONG OPEN' };
    if (plan.status === 'enter-short' || plan.status === 'open-short') return { chip: 'bg-red-500/15 text-down border-red-500/30', word: plan.status === 'enter-short' ? 'SELL NOW' : 'SHORT OPEN' };
    if (plan.status === 'wait-long') return { chip: 'bg-yellow-500/10 text-yellow-500 border-yellow-500/30', word: 'WAIT FOR BUY' };
    if (plan.status === 'wait-short') return { chip: 'bg-yellow-500/10 text-yellow-500 border-yellow-500/30', word: 'WAIT FOR SELL' };
    return { chip: 'bg-white/5 text-gray-400 border-white/10', word: 'NO TRADE' };
};

// Highlights the leading keywords of a step ("STOP-LOSS 123.4:" ...) so the key action stands out
const Step = ({ text }: { text: string }) => {
    const match = text.match(/^([A-Z][A-Z0-9 ()\-]{3,}[A-Z)]?)(\s|:|\.)/);
    if (!match) return <>{text}</>;
    return (
        <>
            <b className="text-gray-100">{match[1]}</b>
            {text.slice(match[1].length)}
        </>
    );
};

const Level = ({ label, value, color }: { label: string; value: number | null; color: 'up' | 'down' | 'white' | 'yellow' }) => (
    <div className="rounded-xl bg-white/[0.04] px-4 py-3">
        <div className="text-xs text-gray-500">{label}</div>
        <div className={cn('mt-1 text-lg font-semibold', color === 'up' && 'text-up', color === 'down' && 'text-down', color === 'yellow' && 'text-yellow-500', color === 'white' && 'text-gray-100')}>
            {value === null ? '—' : fmt(value)}
        </div>
    </div>
);

// What happened to this instrument's earlier signals on this timeframe: the honest answer to "will it reach the target?"
const replayLine = (s: PlanStats) => {
    if (s.trades === 0) return 'No earlier trades from these rules on this timeframe, so there is nothing to compare with.';
    const done = s.targetHits + s.stopHits + s.timeouts;
    return `On this chart, ${s.targetHits} of ${done} earlier trades reached the target, ${s.stopHits} hit the stop and ${s.timeouts} timed out (${s.avgR === null ? '—' : `${s.avgR >= 0 ? '+' : ''}${s.avgR.toFixed(2)}R`} average, after costs).`;
};

const TradePlanCard = ({ plan, updatedAt, tfLabel, stats, context }: { plan: TradePlan; updatedAt: number; tfLabel: string; stats: PlanStats | undefined; context: { text: string; against: boolean } | null }) => {
    const t = tone(plan);
    const waiting = plan.status.startsWith('wait');
    const v = plan.validation;

    return (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span className={cn('rounded-lg border px-3 py-1 text-xs font-bold tracking-wide', t.chip)}>{t.word}</span>
                    <h3 className="text-lg font-semibold text-gray-100">
                        {tfLabel}: {plan.headline}
                    </h3>
                </div>
                <span className="flex items-center gap-1.5 text-xs text-gray-500">
                    <Clock className="h-3.5 w-3.5" />
                    Updated {new Date(updatedAt).toLocaleTimeString()} · refreshes every minute
                </span>
            </div>

            {plan.eventBlackout && (
                <div className="mt-4 flex gap-2 rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-3 text-sm text-yellow-500">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                        <b>News window: do not open new trades.</b> {plan.events[0]?.title} ({plan.events[0]?.currency}) is around now.
                    </span>
                </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                {waiting ? (
                    <Level label={plan.side === 'long' ? 'Buy when a candle closes above' : 'Sell when a candle closes below'} value={plan.trigger} color="yellow" />
                ) : (
                    <Level label="Entry" value={plan.entry} color="white" />
                )}
                <Level label={waiting ? 'Stop-loss (would be)' : 'Stop-loss'} value={plan.stop} color="down" />
                <Level label={waiting ? 'Take-profit (would be)' : 'Take-profit'} value={plan.target} color="up" />
                <div className="rounded-xl bg-white/[0.04] px-4 py-3">
                    <div className="text-xs text-gray-500">Reward : risk</div>
                    <div className="mt-1 text-lg font-semibold text-gray-100">{plan.rr} : 1</div>
                </div>
            </div>

            <ol className="mt-5 space-y-2.5">
                {plan.steps.map((s, i) => (
                    <li key={i} className={cn('flex gap-3 text-sm leading-relaxed text-gray-400', s.startsWith('CAUTION') && 'rounded-lg bg-yellow-500/[0.07] p-2 text-yellow-500')}>
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-semibold text-gray-100">{i + 1}</span>
                        <span>
                            <Step text={s} />
                        </span>
                    </li>
                ))}
            </ol>

            {(stats || context) && (
                <div className="mt-4 space-y-2">
                    {stats && !waiting && plan.status !== 'no-trade' && (
                        <p className="rounded-xl bg-white/[0.04] p-3 text-xs leading-relaxed text-gray-400">
                            <b className="text-gray-100">Will it reach the target? </b>
                            {replayLine(stats)} A target is a statistical edge, not a promise: in sideways markets many trades end at the stop or the time stop.
                        </p>
                    )}
                    {context && (
                        <p className={cn('rounded-xl p-3 text-xs leading-relaxed', context.against ? 'bg-yellow-500/[0.07] text-yellow-500' : 'bg-white/[0.04] text-gray-400')}>
                            <b className={context.against ? 'text-yellow-500' : 'text-gray-100'}>Bigger picture: </b>
                            {context.text}
                        </p>
                    )}
                </div>
            )}

            {plan.checks.length > 0 && (
                <div className="mt-5">
                    <div className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">{plan.checksTitle}</div>
                    <ul className="grid gap-2 md:grid-cols-2">
                        {plan.checks.map((c) => (
                            <li key={c.label} className="flex gap-2 text-xs text-gray-500">
                                {c.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-400" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-gray-600" />}
                                <span>
                                    <b className={c.ok ? 'text-gray-100' : 'text-gray-400'}>{c.label}</b> · {c.detail}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {plan.events.length > 0 && (
                <ul className="mt-4 space-y-1 text-xs text-gray-500">
                    {plan.events.map((e) => (
                        <li key={e.time + e.title} className="flex items-center gap-2">
                            <Circle className="h-2 w-2 fill-yellow-500 text-yellow-500" />
                            High-impact: {e.title} ({e.currency}) · {e.minutesAway >= 0 ? `in ${e.minutesAway} min` : `${-e.minutesAway} min ago`}
                        </li>
                    ))}
                </ul>
            )}

            <div className={cn('mt-5 flex gap-2 rounded-xl p-3 text-xs leading-relaxed', v.level === 'tested' && 'bg-teal-400/[0.07] text-gray-400', v.level === 'none' && 'bg-red-500/[0.08] text-gray-400', v.level === 'untested' && 'bg-white/[0.04] text-gray-500')}>
                <ShieldCheck className={cn('mt-0.5 h-4 w-4 shrink-0', v.level === 'tested' ? 'text-teal-400' : v.level === 'none' ? 'text-red-500' : 'text-gray-500')} />
                <p>
                    <b className="text-gray-100">{v.level === 'tested' ? 'Tested timeframe. ' : v.level === 'none' ? 'No edge found here. ' : 'Untested timeframe. '}</b>
                    {v.text}
                </p>
            </div>
        </div>
    );
};

export default TradePlanCard;
