'use client';

import { useState } from 'react';
import { AlertTriangle, Calculator } from 'lucide-react';
import { sizePosition } from '@/lib/risk';
import { createLocalStore } from '@/lib/local-store';
import { cn } from '@/lib/utils';

type RiskSettings = { account: number; riskPct: number; costBps: number };

const settingsStore = createLocalStore<RiskSettings>('signalist.risk', { account: 10000, riskPct: 1, costBps: 5 });

const money = (v: number) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const plain = (v: number | undefined) => (v === undefined ? '' : String(Number(v.toFixed(v < 10 ? 5 : 2))));

const Field = ({ label, value, onChange, suffix }: { label: string; value: string; onChange: (v: string) => void; suffix?: string }) => (
    <label className="block">
        <span className="text-xs text-gray-500">{label}</span>
        <div className="relative mt-1">
            <input
                value={value}
                onChange={(e) => onChange(e.target.value)}
                inputMode="decimal"
                className="h-10 w-full rounded-lg border border-gray-600 bg-gray-800 px-3 text-sm text-gray-100 focus:border-teal-400 focus:outline-none"
            />
            {suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">{suffix}</span>}
        </div>
    </label>
);

// Turns an entry and a stop into a position size that risks a fixed share of the account.
const PositionSizer = ({ entry, stop, target }: { entry: number; stop: number; target?: number }) => {
    const saved = settingsStore.useStore();
    const [account, setAccount] = useState<string | null>(null);
    const [risk, setRisk] = useState<string | null>(null);
    const [cost, setCost] = useState<string | null>(null);
    const [entryText, setEntryText] = useState(plain(entry));
    const [stopText, setStopText] = useState(plain(stop));
    const [targetText, setTargetText] = useState(plain(target));

    const accountText = account ?? String(saved.account);
    const riskText = risk ?? String(saved.riskPct);
    const costText = cost ?? String(saved.costBps);

    const persist = (patch: Partial<RiskSettings>) => settingsStore.write({ ...settingsStore.read(), ...patch });

    const result = sizePosition({
        account: Number(accountText),
        riskPct: Number(riskText),
        entry: Number(entryText),
        stop: Number(stopText),
        target: targetText.trim() === '' ? null : Number(targetText),
        costBps: Number(costText) || 0,
    });

    return (
        <div className="rounded-xl bg-white/[0.03] p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-100">
                <Calculator className="h-4 w-4 text-teal-400" />
                Position size &amp; risk
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
                <Field label="Account (USD)" value={accountText} onChange={(v) => { setAccount(v); persist({ account: Number(v) || 0 }); }} />
                <Field label="Risk per trade" suffix="%" value={riskText} onChange={(v) => { setRisk(v); persist({ riskPct: Number(v) || 0 }); }} />
                <Field label="Costs per side" suffix="bps" value={costText} onChange={(v) => { setCost(v); persist({ costBps: Number(v) || 0 }); }} />
                <Field label="Entry" value={entryText} onChange={setEntryText} />
                <Field label="Stop" value={stopText} onChange={setStopText} />
                <Field label="Target (optional)" value={targetText} onChange={setTargetText} />
            </div>

            {!result.valid ? (
                <p className="mt-3 text-sm text-gray-500">{result.reason}</p>
            ) : (
                <>
                    <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                        <Stat label={`Size (${result.side})`} value={`${result.units.toLocaleString('en-US', { maximumFractionDigits: 4 })} units`} />
                        <Stat label="Position value" value={`${money(result.positionValue)} · ${result.positionPct.toFixed(0)}%`} />
                        <Stat label="Loss at stop" value={money(result.riskAmount)} tone="down" />
                        <Stat
                            label="Gain at target"
                            value={result.rewardAmount !== null ? `${money(result.rewardAmount)} · ${result.rr?.toFixed(2)}R` : '—'}
                            tone={result.rewardAmount !== null ? 'up' : undefined}
                        />
                        <Stat label="Round-trip costs" value={money(result.costAmount)} />
                        <Stat
                            label="Win rate to break even"
                            value={result.breakEvenWinRate !== null ? `${(result.breakEvenWinRate * 100).toFixed(0)}% before costs` : '—'}
                        />
                    </div>

                    {result.warnings.length > 0 && (
                        <ul className="mt-3 space-y-1">
                            {result.warnings.map((w) => (
                                <li key={w} className="flex gap-2 text-xs text-yellow-500">
                                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                    {w}
                                </li>
                            ))}
                        </ul>
                    )}
                </>
            )}
        </div>
    );
};

const Stat = ({ label, value, tone }: { label: string; value: string; tone?: 'up' | 'down' }) => (
    <div>
        <div className="text-xs text-gray-500">{label}</div>
        <div className={cn('mt-0.5 text-sm font-medium text-gray-100', tone === 'up' && 'text-up', tone === 'down' && 'text-down')}>{value}</div>
    </div>
);

export default PositionSizer;
