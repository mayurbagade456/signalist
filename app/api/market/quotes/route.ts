import { NextRequest, NextResponse } from 'next/server';
import { getQuotes } from '@/lib/market-data';

const SYMBOL_PATTERN = /^[A-Za-z0-9.^=\-]{1,15}$/;

export async function GET(request: NextRequest) {
    const symbols = (request.nextUrl.searchParams.get('symbols') ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => SYMBOL_PATTERN.test(s))
        .slice(0, 30);

    if (symbols.length === 0) return NextResponse.json({ quotes: [] });

    return NextResponse.json({ quotes: await getQuotes(symbols) });
}
