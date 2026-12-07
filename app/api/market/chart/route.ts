import { NextRequest, NextResponse } from 'next/server';
import { getChartSeries, isChartRange } from '@/lib/market-data';

export async function GET(request: NextRequest) {
    const symbol = request.nextUrl.searchParams.get('symbol');
    const range = request.nextUrl.searchParams.get('range') ?? '1d';

    if (!symbol || !/^[A-Za-z0-9.^=\-]{1,15}$/.test(symbol) || !isChartRange(range)) {
        return NextResponse.json({ error: 'Invalid symbol or range' }, { status: 400 });
    }

    const series = await getChartSeries(symbol, range);
    if (!series) return NextResponse.json({ error: 'No data available' }, { status: 404 });

    return NextResponse.json(series);
}
