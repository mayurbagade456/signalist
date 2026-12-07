'use client';

import Link from 'next/link';
import { Bell, BellRing, Trash2 } from 'lucide-react';
import { describeAlert } from '@/lib/alerts';
import { useAlerts } from '@/lib/use-alerts';
import { useQuotes } from '@/lib/use-quotes';
import { cn, formatMarketValue } from '@/lib/utils';

const AlertsView = () => {
    const { alerts, remove, clearTriggered } = useAlerts();
    const active = alerts.filter((a) => a.triggeredAt === undefined);
    const done = alerts.filter((a) => a.triggeredAt !== undefined);
    const { quotes } = useQuotes([...new Set(active.map((a) => a.symbol))]);

    if (alerts.length === 0) {
        return (
            <section className="surface flex flex-col items-center gap-4 py-20 text-center">
                <Bell className="h-10 w-10 text-yellow-500" />
                <h1 className="text-2xl font-semibold text-gray-100">No price alerts yet</h1>
                <p className="max-w-md text-gray-400">
                    Open any stock, gold, forex pair or crypto page and set a target price. You&apos;ll get a notification here
                    when it is reached, as long as Signalist is open in a tab.
                </p>
                <Link href="/stocks/GC%3DF" className="yellow-btn flex items-center rounded-md px-5 font-semibold">
                    Set an alert on gold
                </Link>
            </section>
        );
    }

    const row = (a: (typeof alerts)[number]) => {
        const quote = quotes[a.symbol];
        return (
            <tr key={a.id}>
                <td>
                    <Link href={`/stocks/${encodeURIComponent(a.symbol)}`} className="font-medium text-gray-100 hover:text-teal-400">
                        {a.name}
                    </Link>
                    <div className="text-xs text-gray-500">{a.symbol}</div>
                </td>
                <td className={cn(a.direction === 'above' ? 'text-up' : 'text-down')}>{describeAlert(a)}</td>
                <td className="text-right text-gray-100">
                    {a.triggeredAt !== undefined
                        ? `${formatMarketValue(a.symbol, a.triggeredPrice ?? a.target)} · ${new Date(a.triggeredAt).toLocaleString()}`
                        : quote
                          ? formatMarketValue(a.symbol, quote.price)
                          : '—'}
                </td>
                <td className="text-right">
                    <button aria-label="Remove alert" onClick={() => remove(a.id)} className="text-gray-500 hover:text-red-500">
                        <Trash2 className="h-4 w-4" />
                    </button>
                </td>
            </tr>
        );
    };

    return (
        <div className="space-y-10">
            <section className="space-y-4">
                <h1 className="section-title">Active alerts</h1>
                {active.length === 0 ? (
                    <div className="surface p-6 text-gray-500">No active alerts.</div>
                ) : (
                    <div className="surface overflow-x-auto">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Instrument</th>
                                    <th>Triggers when it</th>
                                    <th className="text-right">Price now</th>
                                    <th aria-label="Remove" />
                                </tr>
                            </thead>
                            <tbody>{active.map(row)}</tbody>
                        </table>
                    </div>
                )}
                <p className="text-xs text-gray-500">
                    Prices are checked every minute while Signalist is open. Nothing runs when the site is closed, because
                    alerts are stored only in this browser.
                </p>
            </section>

            {done.length > 0 && (
                <section className="space-y-4">
                    <div className="flex items-center justify-between">
                        <h2 className="section-title flex items-center gap-2">
                            <BellRing className="h-5 w-5 text-yellow-500" /> Triggered
                        </h2>
                        <button onClick={clearTriggered} className="text-sm text-gray-500 hover:text-teal-400">
                            Clear
                        </button>
                    </div>
                    <div className="surface overflow-x-auto">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Instrument</th>
                                    <th>Condition</th>
                                    <th className="text-right">Triggered at</th>
                                    <th aria-label="Remove" />
                                </tr>
                            </thead>
                            <tbody>{done.map(row)}</tbody>
                        </table>
                    </div>
                </section>
            )}
        </div>
    );
};

export default AlertsView;
