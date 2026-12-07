'use client';

import { useState } from 'react';
import MarketChart from '@/components/MarketChart';
import { cn, formatMarketValue } from '@/lib/utils';

type SummaryItem = {
    symbol: string;
    name: string;
    tag: string;
    price?: number;
    changePercent?: number;
};

type SummaryGroup = { label: string; items: SummaryItem[] };

const MarketSummary = ({ groups }: { groups: SummaryGroup[] }) => {
    const [groupIndex, setGroupIndex] = useState(0);
    const [symbol, setSymbol] = useState(groups[0].items[0].symbol);
    const group = groups[groupIndex];

    const selectGroup = (index: number) => {
        setGroupIndex(index);
        setSymbol(groups[index].items[0].symbol);
    };

    return (
        <div className="surface p-5">
            <div className="mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-white/5 p-1">
                {groups.map((g, i) => (
                    <button
                        key={g.label}
                        onClick={() => selectGroup(i)}
                        className={cn(
                            'whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors',
                            i === groupIndex ? 'bg-white/15 text-gray-100' : 'text-gray-500 hover:text-gray-100'
                        )}
                    >
                        {g.label}
                    </button>
                ))}
            </div>

            <MarketChart key={symbol} symbol={symbol} />

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {group.items.map((item) => {
                    const up = (item.changePercent ?? 0) >= 0;
                    const selected = item.symbol === symbol;

                    return (
                        <button
                            key={item.symbol}
                            onClick={() => setSymbol(item.symbol)}
                            className={cn(
                                'rounded-xl border p-3.5 text-left transition-colors',
                                selected
                                    ? 'border-teal-400/40 bg-teal-400/[0.06]'
                                    : 'border-gray-600 bg-white/[0.02] hover:border-gray-500'
                            )}
                        >
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-gray-400">{item.name}</span>
                                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-gray-400">
                                    {item.tag}
                                </span>
                            </div>
                            <div className="mt-2 flex items-baseline gap-2">
                                <span className="text-lg font-semibold text-gray-100">
                                    {item.price !== undefined ? formatMarketValue(item.symbol, item.price) : '—'}
                                </span>
                                {item.changePercent !== undefined && (
                                    <span className={cn('text-xs font-medium', up ? 'text-up' : 'text-down')}>
                                        {up ? '+' : ''}
                                        {item.changePercent.toFixed(2)}%
                                    </span>
                                )}
                            </div>
                        </button>
                    );
                })}
            </div>
        </div>
    );
};

export default MarketSummary;
