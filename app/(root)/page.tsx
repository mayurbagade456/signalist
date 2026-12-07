import Link from 'next/link';
import MarketSummary from '@/components/MarketSummary';
import WatchlistPanel from '@/components/WatchlistPanel';
import TopStocksTable from '@/components/TopStocksTable';
import NewsList from '@/components/NewsList';
import { MARKET_SUMMARY_GROUPS, TOP_STOCK_SYMBOLS } from '@/lib/constants';
import { getQuotes } from '@/lib/market-data';
import { getNews } from '@/lib/actions/finnhub.actions';

export const dynamic = 'force-dynamic';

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
    const summarySymbols = MARKET_SUMMARY_GROUPS.flatMap((g) => g.items.map((i) => i.symbol));

    const [summaryQuotes, topQuotes, news] = await Promise.all([
        getQuotes(summarySymbols),
        getQuotes(TOP_STOCK_SYMBOLS),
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

    return (
        <div className="space-y-12">
            <div>
                <h1 className="text-3xl font-semibold tracking-tight text-gray-100 md:text-4xl">Market overview</h1>
                <p className="mt-1.5 text-gray-500">Here&apos;s what&apos;s moving the markets right now.</p>
            </div>

            <div className="grid gap-10 xl:grid-cols-5">
                <section className="xl:col-span-3">
                    <SectionHeader title="Market Summary" />
                    <MarketSummary groups={groups} />
                </section>

                <section className="xl:col-span-2">
                    <SectionHeader title="Your Watchlist" href="/watchlist" />
                    <WatchlistPanel />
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
