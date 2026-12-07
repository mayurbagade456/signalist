import Link from 'next/link';
import { headers } from 'next/headers';
import { Star } from 'lucide-react';
import MarketSummary from '@/components/MarketSummary';
import WatchlistCards from '@/components/WatchlistCards';
import TopStocksTable from '@/components/TopStocksTable';
import NewsList from '@/components/NewsList';
import { auth } from '@/lib/better-auth/auth';
import { MARKET_SUMMARY_GROUPS, TOP_STOCK_SYMBOLS } from '@/lib/constants';
import { getQuotes } from '@/lib/market-data';
import { getUserWatchlist } from '@/lib/actions/watchlist.actions';
import { getNews } from '@/lib/actions/finnhub.actions';

export const dynamic = 'force-dynamic';

const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
};

const SectionHeader = ({ title, href }: { title: string; href?: string }) => (
    <div className="mb-4 flex items-center justify-between">
        <h2 className="section-title">{title}</h2>
        {href && (
            <Link href={href} className="text-sm text-gray-500 transition-colors hover:text-teal-400">
                View all
            </Link>
        )}
    </div>
);

const Home = async () => {
    const session = await auth.api.getSession({ headers: await headers() });
    const firstName = session?.user?.name?.split(' ')[0] ?? 'there';

    const summarySymbols = MARKET_SUMMARY_GROUPS.flatMap((g) => g.items.map((i) => i.symbol));
    const watchlist = await getUserWatchlist();
    const watchlistSymbols = watchlist.slice(0, 6).map((i) => i.symbol);

    const [summaryQuotes, topQuotes, watchQuotes, news] = await Promise.all([
        getQuotes(summarySymbols),
        getQuotes(TOP_STOCK_SYMBOLS),
        getQuotes(watchlistSymbols),
        getNews().catch(() => []),
    ]);

    const summaryBySymbol = new Map(summaryQuotes.map((q) => [q.symbol, q]));
    const groups = MARKET_SUMMARY_GROUPS.map((group) => ({
        label: group.label,
        items: group.items.map((item) => {
            const quote = summaryBySymbol.get(item.symbol.toUpperCase());
            return { ...item, price: quote?.price, changePercent: quote?.changePercent };
        }),
    }));
    const watchNames = Object.fromEntries(watchlist.map((i) => [i.symbol, i.company]));

    return (
        <div className="space-y-12">
            <div>
                <h1 className="text-3xl font-semibold tracking-tight text-gray-100 md:text-4xl">
                    {greeting()}, {firstName}
                </h1>
                <p className="mt-1.5 text-gray-500">Here&apos;s what&apos;s moving the markets right now.</p>
            </div>

            <div className="grid gap-10 xl:grid-cols-5">
                <section className="xl:col-span-3">
                    <SectionHeader title="Market Summary" />
                    <MarketSummary groups={groups} />
                </section>

                <section className="xl:col-span-2">
                    <SectionHeader title="Your Watchlist" href="/watchlist" />
                    {watchQuotes.length > 0 ? (
                        <WatchlistCards quotes={watchQuotes} names={watchNames} />
                    ) : (
                        <div className="surface flex h-[calc(100%-3rem)] min-h-56 flex-col items-center justify-center gap-3 p-8 text-center">
                            <Star className="h-8 w-8 text-yellow-500" />
                            <p className="text-gray-400">Star a stock to follow it here.</p>
                            <Link href="/stocks/AAPL" className="text-sm font-medium text-teal-400 hover:underline">
                                Browse AAPL →
                            </Link>
                        </div>
                    )}
                </section>
            </div>

            <div className="grid gap-10 xl:grid-cols-5">
                <section className="xl:col-span-3">
                    <SectionHeader title="Today's Top Stocks" />
                    <TopStocksTable quotes={topQuotes} />
                </section>

                <section className="xl:col-span-2">
                    <SectionHeader title="Financial News" />
                    <NewsList articles={news} />
                </section>
            </div>
        </div>
    );
};

export default Home;
