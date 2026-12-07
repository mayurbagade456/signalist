import { NextRequest, NextResponse } from 'next/server';
import { getNews } from '@/lib/actions/finnhub.actions';

const SYMBOL_PATTERN = /^[A-Za-z0-9.^=\-]{1,15}$/;

export async function GET(request: NextRequest) {
    const symbols = (request.nextUrl.searchParams.get('symbols') ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => SYMBOL_PATTERN.test(s))
        .slice(0, 3);

    try {
        return NextResponse.json({ articles: await getNews(symbols) });
    } catch {
        return NextResponse.json({ articles: [] });
    }
}
