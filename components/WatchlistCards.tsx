import Link from 'next/link';
import { cn, formatPrice } from '@/lib/utils';
import type { Quote } from '@/lib/market-data';

const PALETTE = ['#5862FF', '#0FEDBE', '#FF8243', '#D13BFF', '#FDD458', '#38BDF8'];

export const SymbolBadge = ({ symbol, className }: { symbol: string; className?: string }) => {
    const color = PALETTE[[...symbol].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % PALETTE.length];

    return (
        <span
            className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold', className)}
            style={{ background: `${color}26`, color }}
        >
            {symbol.replace(/[^A-Za-z]/g, '').slice(0, 2)}
        </span>
    );
};

const WatchlistCards = ({ quotes, names }: { quotes: Quote[]; names: Record<string, string> }) => (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {quotes.map((quote) => {
            const up = quote.changePercent >= 0;
            return (
                <Link
                    key={quote.symbol}
                    href={`/stocks/${quote.symbol}`}
                    className="surface group p-4 transition-colors hover:border-gray-500"
                >
                    <div className="flex items-center gap-3">
                        <SymbolBadge symbol={quote.symbol} />
                        <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-gray-100">
                                {names[quote.symbol] ?? quote.name}
                            </div>
                            <div className="text-xs text-gray-500">{quote.symbol}</div>
                        </div>
                    </div>
                    <div className="mt-4 flex items-end justify-between">
                        <span className="text-xl font-semibold text-gray-100">{formatPrice(quote.price)}</span>
                        <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', up ? 'bg-teal-400/10 text-up' : 'bg-red-500/10 text-down')}>
                            {up ? '+' : ''}
                            {quote.changePercent.toFixed(2)}%
                        </span>
                    </div>
                </Link>
            );
        })}
    </div>
);

export default WatchlistCards;
