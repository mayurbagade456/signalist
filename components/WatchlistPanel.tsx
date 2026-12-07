'use client';

import Link from 'next/link';
import { Star } from 'lucide-react';
import WatchlistCards from '@/components/WatchlistCards';
import { useWatchlist } from '@/lib/use-watchlist';
import { useQuotes } from '@/lib/use-quotes';

const WatchlistPanel = () => {
    const { items } = useWatchlist();
    const shown = items.slice(0, 6);
    const { quotes } = useQuotes(shown.map((i) => i.symbol));

    const available = shown.map((i) => quotes[i.symbol]).filter(Boolean);
    const names = Object.fromEntries(items.map((i) => [i.symbol, i.company]));

    if (available.length > 0) return <WatchlistCards quotes={available} names={names} />;

    return (
        <div className="surface flex min-h-56 flex-col items-center justify-center gap-3 p-8 text-center">
            <Star className="h-8 w-8 text-yellow-500" />
            <p className="text-gray-400">{items.length ? 'Loading your stocks…' : 'Star a stock to follow it here.'}</p>
            {items.length === 0 && (
                <Link href="/stocks/AAPL" className="text-sm font-medium text-teal-400 hover:underline">
                    Browse AAPL →
                </Link>
            )}
        </div>
    );
};

export default WatchlistPanel;
