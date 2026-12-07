'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Star } from 'lucide-react';
import NewsList from '@/components/NewsList';
import WatchlistButton from '@/components/WatchlistButton';
import { useWatchlist } from '@/lib/use-watchlist';
import { useQuotes } from '@/lib/use-quotes';
import { cn, formatChangePercent, formatPrice } from '@/lib/utils';

const formatVolume = (volume?: number) =>
    volume ? new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(volume) : '—';

const WatchlistView = () => {
    const { items } = useWatchlist();
    const symbols = items.map((i) => i.symbol);
    const { quotes } = useQuotes(symbols);
    const [news, setNews] = useState<MarketNewsArticle[]>([]);
    const newsKey = symbols.slice(0, 3).join(',');

    useEffect(() => {
        if (!newsKey) {
            setNews([]);
            return;
        }
        fetch(`/api/market/news?symbols=${newsKey}`)
            .then((res) => res.json())
            .then((data: { articles: MarketNewsArticle[] }) => setNews(data.articles))
            .catch(() => setNews([]));
    }, [newsKey]);

    if (items.length === 0) {
        return (
            <section className="surface flex flex-col items-center gap-4 py-20 text-center">
                <Star className="h-10 w-10 text-yellow-500" />
                <h1 className="text-2xl font-semibold text-gray-100">Your watchlist is empty</h1>
                <p className="max-w-md text-gray-400">
                    Search for a company and tap the star to start tracking prices and news here. Your list is saved in
                    this browser.
                </p>
                <Link href="/stocks/AAPL" className="yellow-btn flex items-center rounded-md px-5 font-semibold">
                    Explore AAPL
                </Link>
            </section>
        );
    }

    return (
        <div className="space-y-10">
            <section className="space-y-4">
                <h1 className="section-title">Your Watchlist</h1>
                <div className="surface overflow-x-auto">
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Company</th>
                                <th>Symbol</th>
                                <th className="text-right">Price</th>
                                <th className="text-right">Change</th>
                                <th className="hidden text-right md:table-cell">Day range</th>
                                <th className="hidden text-right md:table-cell">Volume</th>
                                <th aria-label="Remove" />
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((item) => {
                                const quote = quotes[item.symbol];
                                const up = (quote?.changePercent ?? 0) >= 0;
                                return (
                                    <tr key={item.symbol}>
                                        <td>
                                            <Link
                                                href={`/stocks/${item.symbol}`}
                                                className="font-medium text-gray-100 hover:text-teal-400"
                                            >
                                                {item.company}
                                            </Link>
                                        </td>
                                        <td className="text-gray-400">{item.symbol}</td>
                                        <td className="text-right text-gray-100">{quote ? formatPrice(quote.price) : '—'}</td>
                                        <td className={cn('text-right', up ? 'text-up' : 'text-down')}>
                                            {quote ? formatChangePercent(quote.changePercent) || '0.00%' : '—'}
                                        </td>
                                        <td className="hidden text-right text-gray-400 md:table-cell">
                                            {quote?.dayLow && quote.dayHigh
                                                ? `${quote.dayLow.toFixed(2)} – ${quote.dayHigh.toFixed(2)}`
                                                : '—'}
                                        </td>
                                        <td className="hidden text-right text-gray-400 md:table-cell">
                                            {formatVolume(quote?.volume)}
                                        </td>
                                        <td className="text-right">
                                            <WatchlistButton symbol={item.symbol} company={item.company} type="icon" />
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </section>

            <section className="space-y-4">
                <h2 className="section-title">News for your stocks</h2>
                <NewsList articles={news} />
            </section>
        </div>
    );
};

export default WatchlistView;
