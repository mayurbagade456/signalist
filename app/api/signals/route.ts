import { NextRequest, NextResponse } from 'next/server';
import { isTimeframe } from '@/lib/indicators/timeframes';
import { analyzeAllTimeframes, confluence, getChartPayload } from '@/lib/signals';

const SYMBOL_PATTERN = /^[A-Za-z0-9.^=\-]{1,15}$/;

// GET /api/signals?symbol=AAPL            -> bias, trade plan and confluence per timeframe
// GET /api/signals?symbol=AAPL&tf=1h      -> candles, markers and trades for one timeframe
export async function GET(request: NextRequest) {
    const symbol = request.nextUrl.searchParams.get('symbol');
    const tf = request.nextUrl.searchParams.get('tf');

    if (!symbol || !SYMBOL_PATTERN.test(symbol)) {
        return NextResponse.json({ error: 'Invalid symbol' }, { status: 400 });
    }

    if (tf) {
        if (!isTimeframe(tf)) return NextResponse.json({ error: 'Invalid timeframe' }, { status: 400 });

        const payload = await getChartPayload(symbol, tf);
        if (!payload) return NextResponse.json({ error: 'Not enough data for this symbol and timeframe' }, { status: 404 });
        return NextResponse.json(payload);
    }

    const { signals, plans } = await analyzeAllTimeframes(symbol);
    if (signals.length === 0) return NextResponse.json({ error: 'No data available' }, { status: 404 });

    return NextResponse.json({ symbol, signals, plans, confluence: confluence(signals) });
}
