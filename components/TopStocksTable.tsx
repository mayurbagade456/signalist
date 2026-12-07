import Link from 'next/link';
import { SymbolBadge } from '@/components/WatchlistCards';
import { cn, formatPrice } from '@/lib/utils';
import { Quote } from '@/lib/market-data';

const formatVolume = (volume?: number) =>
    volume ? new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(volume) : '—';

const TopStocksTable = ({ quotes }: { quotes: Quote[] }) => (
    <div className="surface overflow-x-auto">
        <table className="data-table">
            <thead>
                <tr>
                    <th>Company</th>
                    <th className="text-right">Price</th>
                    <th className="text-right">Change</th>
                    <th className="hidden text-right md:table-cell">Day range</th>
                    <th className="hidden text-right lg:table-cell">Volume</th>
                </tr>
            </thead>
            <tbody>
                {quotes.map((quote) => {
                    const up = quote.changePercent >= 0;
                    return (
                        <tr key={quote.symbol}>
                            <td>
                                <Link href={`/stocks/${quote.symbol}`} className="flex items-center gap-3">
                                    <SymbolBadge symbol={quote.symbol} className="h-8 w-8 text-xs" />
                                    <span>
                                        <span className="block max-w-[180px] truncate font-medium text-gray-100">{quote.name}</span>
                                        <span className="text-xs text-gray-500">{quote.symbol}</span>
                                    </span>
                                </Link>
                            </td>
                            <td className="text-right font-medium text-gray-100">{formatPrice(quote.price)}</td>
                            <td className={cn('text-right font-medium', up ? 'text-up' : 'text-down')}>
                                {up ? '+' : ''}
                                {quote.changePercent.toFixed(2)}%
                            </td>
                            <td className="hidden text-right text-gray-400 md:table-cell">
                                {quote.dayLow && quote.dayHigh ? `${quote.dayLow.toFixed(2)} – ${quote.dayHigh.toFixed(2)}` : '—'}
                            </td>
                            <td className="hidden text-right text-gray-400 lg:table-cell">{formatVolume(quote.volume)}</td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    </div>
);

export default TopStocksTable;
