import Link from 'next/link';
import { Star } from 'lucide-react';
import WatchlistTable from '@/components/WatchlistTable';
import NewsList from '@/components/NewsList';
import { getUserWatchlist } from '@/lib/actions/watchlist.actions';
import { getNews } from '@/lib/actions/finnhub.actions';
import { getQuotes } from '@/lib/market-data';

export const dynamic = 'force-dynamic';

const WatchlistPage = async () => {
    const items = await getUserWatchlist();

    if (items.length === 0) {
        return (
            <section className="surface flex flex-col items-center gap-4 py-20 text-center">
                <Star className="h-10 w-10 text-yellow-500" />
                <h1 className="text-2xl font-semibold text-gray-100">Your watchlist is empty</h1>
                <p className="max-w-md text-gray-400">
                    Search for a company and tap the star to start tracking prices and news here.
                </p>
                <Link href="/stocks/AAPL" className="yellow-btn rounded-md px-5 py-2.5 font-semibold">
                    Explore AAPL
                </Link>
            </section>
        );
    }

    const symbols = items.map((i) => i.symbol);
    const [quotes, news] = await Promise.all([
        getQuotes(symbols),
        getNews(symbols.slice(0, 3)).catch(() => []),
    ]);
    const quoteBySymbol = new Map(quotes.map((q) => [q.symbol, q]));

    const rows = items.map((item) => {
        const quote = quoteBySymbol.get(item.symbol);
        return {
            symbol: item.symbol,
            company: item.company,
            price: quote?.price,
            change: quote?.change,
            changePercent: quote?.changePercent,
            dayHigh: quote?.dayHigh,
            dayLow: quote?.dayLow,
            volume: quote?.volume,
        };
    });

    return (
        <div className="space-y-10">
            <section className="space-y-4">
                <h1 className="section-title">Your Watchlist</h1>
                <WatchlistTable rows={rows} />
            </section>

            <section className="space-y-4">
                <h2 className="section-title">News for your stocks</h2>
                <NewsList articles={news} />
            </section>
        </div>
    );
};

export default WatchlistPage;
