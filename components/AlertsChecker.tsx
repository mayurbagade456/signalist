'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';
import { describeAlert, isTriggered } from '@/lib/alerts';
import { readAlerts, useAlerts, writeAlerts } from '@/lib/use-alerts';
import type { Quote } from '@/lib/market-data';

const CHECK_EVERY_MS = 60_000;

// Checks active alerts against live prices while the site is open, in any page of the app.
const AlertsChecker = () => {
    const { alerts } = useAlerts();
    const symbols = [...new Set(alerts.filter((a) => a.triggeredAt === undefined).map((a) => a.symbol))].join(',');

    useEffect(() => {
        if (!symbols) return;
        let cancelled = false;

        const check = async () => {
            try {
                const res = await fetch(`/api/market/quotes?symbols=${encodeURIComponent(symbols)}`);
                const { quotes }: { quotes: Quote[] } = await res.json();
                if (cancelled) return;

                const prices = new Map(quotes.map((q) => [q.symbol, q.price]));
                const current = readAlerts();
                const fired = current.filter((a) => {
                    const price = prices.get(a.symbol);
                    return a.triggeredAt === undefined && price !== undefined && isTriggered(a, price);
                });
                if (fired.length === 0) return;

                const now = Date.now();
                writeAlerts(
                    current.map((a) => {
                        const hit = fired.find((f) => f.id === a.id);
                        return hit ? { ...a, triggeredAt: now, triggeredPrice: prices.get(a.symbol) } : a;
                    })
                );

                fired.forEach((a) => {
                    const price = prices.get(a.symbol) as number;
                    const message = `${a.symbol} ${describeAlert(a)} (now ${price.toLocaleString('en-US', { maximumFractionDigits: 4 })})`;
                    toast.success('Price alert', { description: message, duration: 15000 });
                    if ('Notification' in window && Notification.permission === 'granted') {
                        new Notification(`Signalist: ${a.symbol}`, { body: message });
                    }
                });
            } catch {
                // try again on the next tick
            }
        };

        check();
        const timer = setInterval(check, CHECK_EVERY_MS);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [symbols]);

    return null;
};

export default AlertsChecker;
