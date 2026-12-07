'use client';

import { useEffect, useState } from 'react';
import type { Quote } from '@/lib/market-data';

// Polls the quotes API so watchlist prices stay fresh while the page is open.
export function useQuotes(symbols: string[], refreshMs = 60_000) {
    const [quotes, setQuotes] = useState<Record<string, Quote>>({});
    const [loading, setLoading] = useState(symbols.length > 0);
    const key = symbols.join(',');

    useEffect(() => {
        if (!key) {
            setQuotes({});
            setLoading(false);
            return;
        }

        let cancelled = false;
        const load = async () => {
            try {
                const res = await fetch(`/api/market/quotes?symbols=${encodeURIComponent(key)}`);
                const data: { quotes: Quote[] } = await res.json();
                if (!cancelled) setQuotes(Object.fromEntries(data.quotes.map((q) => [q.symbol, q])));
            } catch {
                // keep the previous prices on a failed refresh
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        setLoading(true);
        load();
        const timer = setInterval(load, refreshMs);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [key, refreshMs]);

    return { quotes, loading };
}
