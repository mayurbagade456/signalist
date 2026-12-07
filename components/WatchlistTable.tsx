'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import WatchlistButton from '@/components/WatchlistButton';
import { cn, formatChangePercent, formatPrice } from '@/lib/utils';

export type WatchlistRow = {
    symbol: string;
    company: string;
    price?: number;
    change?: number;
    changePercent?: number;
    dayHigh?: number;
    dayLow?: number;
    volume?: number;
};

const formatVolume = (volume?: number) => {
    if (!volume) return '—';
    return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(volume);
};

const WatchlistTable = ({ rows }: { rows: WatchlistRow[] }) => {
    const router = useRouter();

    return (
        <div className="surface overflow-x-auto">
            <table className="data-table">
                <thead>
                    <tr>
                        <th>Company</th>
                        <th>Symbol</th>
                        <th className="text-right">Price</th>
                        <th className="text-right">Change</th>
                        <th className="text-right hidden md:table-cell">Day range</th>
                        <th className="text-right hidden md:table-cell">Volume</th>
                        <th aria-label="Remove" />
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => {
                        const up = (row.changePercent ?? 0) >= 0;
                        return (
                            <tr key={row.symbol}>
                                <td>
                                    <Link href={`/stocks/${row.symbol}`} className="font-medium text-gray-100 hover:text-teal-400">
                                        {row.company}
                                    </Link>
                                </td>
                                <td className="text-gray-400">{row.symbol}</td>
                                <td className="text-right text-gray-100">{row.price ? formatPrice(row.price) : '—'}</td>
                                <td className={cn('text-right', up ? 'text-up' : 'text-down')}>
                                    {row.changePercent !== undefined
                                        ? (formatChangePercent(row.changePercent) || '0.00%')
                                        : '—'}
                                </td>
                                <td className="text-right text-gray-400 hidden md:table-cell">
                                    {row.dayLow && row.dayHigh ? `${row.dayLow.toFixed(2)} – ${row.dayHigh.toFixed(2)}` : '—'}
                                </td>
                                <td className="text-right text-gray-400 hidden md:table-cell">{formatVolume(row.volume)}</td>
                                <td className="text-right">
                                    <WatchlistButton
                                        symbol={row.symbol}
                                        company={row.company}
                                        isInWatchlist
                                        type="icon"
                                        onWatchlistChange={() => router.refresh()}
                                    />
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
};

export default WatchlistTable;
