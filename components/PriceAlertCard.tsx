'use client';

import { useState } from 'react';
import { Bell, BellRing, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { describeAlert, directionFor } from '@/lib/alerts';
import { useAlerts } from '@/lib/use-alerts';
import { formatMarketValue } from '@/lib/utils';

const PriceAlertCard = ({ symbol, name, price }: { symbol: string; name: string; price?: number }) => {
    const { alerts, add, remove } = useAlerts();
    const [target, setTarget] = useState('');
    const mine = alerts.filter((a) => a.symbol === symbol);
    const active = mine.filter((a) => a.triggeredAt === undefined);
    const canNotify = typeof window !== 'undefined' && 'Notification' in window;

    const create = () => {
        const value = Number(target);
        if (!(value > 0)) return toast.error('Enter a target price above zero.');
        if (price !== undefined && value === price) return toast.error('The target equals the current price.');

        const direction = price !== undefined ? directionFor(value, price) : 'above';
        add({ symbol, name, direction, target: value });
        setTarget('');
        toast.success(`Alert set: ${symbol} ${describeAlert({ direction, target: value })}`);
        if (canNotify && Notification.permission === 'default') Notification.requestPermission();
    };

    return (
        <div className="surface p-5">
            <div className="mb-3 flex items-center gap-2">
                <Bell className="h-4 w-4 text-yellow-500" />
                <h2 className="text-lg font-semibold text-gray-100">Price alert</h2>
            </div>

            <div className="flex gap-2">
                <input
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && create()}
                    inputMode="decimal"
                    placeholder={price !== undefined ? `Target, e.g. ${formatMarketValue(symbol, price * 1.05).replace(/[$,]/g, '')}` : 'Target price'}
                    className="h-11 min-w-0 flex-1 rounded-xl border border-gray-600 bg-gray-800 px-3 text-gray-100 placeholder:text-gray-500 focus:border-teal-400 focus:outline-none"
                />
                <button onClick={create} className="yellow-btn h-11 px-4 text-sm">
                    Add
                </button>
            </div>
            <p className="mt-2 text-xs text-gray-500">
                Checked every minute while Signalist is open. Alerts live in this browser; enable notifications to be pinged
                from another tab.
            </p>

            {active.length > 0 && (
                <ul className="mt-4 space-y-2">
                    {active.map((a) => (
                        <li key={a.id} className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-2 text-sm">
                            <span className="text-gray-100">
                                <BellRing className="mr-2 inline h-3.5 w-3.5 text-yellow-500" />
                                {describeAlert(a)}
                            </span>
                            <button aria-label="Remove alert" onClick={() => remove(a.id)} className="text-gray-500 hover:text-red-500">
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

export default PriceAlertCard;
