// Key-less market data helpers backed by Yahoo Finance's public endpoints.
// They power the dashboard, watchlist and search when no Finnhub key is configured.

const CHART_URL = 'https://query1.finance.yahoo.com/v8/finance/chart';
const SEARCH_URL = 'https://query2.finance.yahoo.com/v1/finance/search';
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; Signalist/1.0)' };

export type ChartRange = '1d' | '5d' | '1mo' | '6mo' | '1y' | '5y';

const RANGE_INTERVAL: Record<ChartRange, string> = {
    '1d': '5m',
    '5d': '30m',
    '1mo': '1d',
    '6mo': '1d',
    '1y': '1wk',
    '5y': '1mo',
};

export const isChartRange = (value: string): value is ChartRange => value in RANGE_INTERVAL;

export type Quote = {
    symbol: string;
    name: string;
    price: number;
    change: number;
    changePercent: number;
    previousClose: number;
    dayHigh?: number;
    dayLow?: number;
    volume?: number;
    exchange?: string;
    currency?: string;
};

export type ChartPoint = { t: number; c: number };

type YahooMeta = {
    symbol?: string;
    longName?: string;
    shortName?: string;
    regularMarketPrice?: number;
    chartPreviousClose?: number;
    previousClose?: number;
    regularMarketDayHigh?: number;
    regularMarketDayLow?: number;
    regularMarketVolume?: number;
    fullExchangeName?: string;
    currency?: string;
};

type YahooSearchQuote = { symbol?: string; quoteType?: string; longname?: string; shortname?: string; exchDisp?: string; exchange?: string; typeDisp?: string };

type YahooNewsItem = {
    title: string;
    publisher?: string;
    link: string;
    providerPublishTime: number;
    relatedTickers?: string[];
    thumbnail?: { resolutions?: { url: string; tag?: string }[] };
};

type YahooChartResult = {
    meta: YahooMeta;
    timestamp?: number[];
    indicators: { quote: { close: (number | null)[] }[] };
};

async function fetchChart(symbol: string, range: ChartRange, revalidate: number): Promise<YahooChartResult | null> {
    const url = `${CHART_URL}/${encodeURIComponent(symbol)}?range=${range}&interval=${RANGE_INTERVAL[range]}`;

    try {
        const res = await fetch(url, { headers: HEADERS, next: { revalidate } });
        if (!res.ok) return null;
        const json = await res.json();
        return json?.chart?.result?.[0] ?? null;
    } catch (err) {
        console.error('Market data request failed for', symbol, err);
        return null;
    }
}

function toQuote(symbol: string, meta: YahooMeta): Quote | null {
    const price = meta.regularMarketPrice;
    const previousClose = meta.chartPreviousClose ?? meta.previousClose;
    if (typeof price !== 'number' || typeof previousClose !== 'number') return null;

    const change = price - previousClose;

    return {
        symbol: String(meta.symbol || symbol).toUpperCase(),
        name: meta.longName || meta.shortName || symbol,
        price,
        change,
        changePercent: previousClose ? (change / previousClose) * 100 : 0,
        previousClose,
        dayHigh: meta.regularMarketDayHigh,
        dayLow: meta.regularMarketDayLow,
        volume: meta.regularMarketVolume,
        exchange: meta.fullExchangeName,
        currency: meta.currency,
    };
}

export async function getQuote(symbol: string): Promise<Quote | null> {
    const result = await fetchChart(symbol, '1d', 60);
    return result ? toQuote(symbol, result.meta) : null;
}

export async function getQuotes(symbols: string[]): Promise<Quote[]> {
    const quotes = await Promise.all(symbols.map((symbol) => getQuote(symbol)));
    return quotes.filter((quote): quote is Quote => quote !== null);
}

export async function getChartSeries(symbol: string, range: ChartRange = '1d') {
    const result = await fetchChart(symbol, range, 120);
    if (!result?.timestamp) return null;

    const closes = result.indicators.quote[0]?.close ?? [];
    const points: ChartPoint[] = [];
    result.timestamp.forEach((t, i) => {
        const c = closes[i];
        if (typeof c === 'number') points.push({ t, c });
    });

    const quote = toQuote(symbol, result.meta);
    return { points, previousClose: quote?.previousClose ?? points[0]?.c ?? 0, quote };
}

export async function searchYahooSymbols(query: string): Promise<Stock[]> {
    try {
        const res = await fetch(`${SEARCH_URL}?q=${encodeURIComponent(query)}&quotesCount=15&newsCount=0`, {
            headers: HEADERS,
            next: { revalidate: 1800 },
        });
        if (!res.ok) return [];
        const json = await res.json();

        return (json.quotes ?? [])
            .filter((q: YahooSearchQuote) => q.symbol && (q.quoteType === 'EQUITY' || q.quoteType === 'ETF' || q.quoteType === 'INDEX'))
            .map((q: YahooSearchQuote) => ({
                symbol: String(q.symbol).toUpperCase(),
                name: q.longname || q.shortname || q.symbol,
                exchange: q.exchDisp || q.exchange || 'US',
                type: q.typeDisp || q.quoteType,
            }));
    } catch (err) {
        console.error('Yahoo search failed:', err);
        return [];
    }
}

const mapNews = (news: YahooNewsItem[]): MarketNewsArticle[] =>
    news.map((n, i) => ({
        id: i,
        headline: n.title,
        summary: '',
        source: n.publisher || 'Yahoo Finance',
        url: n.link,
        datetime: n.providerPublishTime,
        category: 'general',
        related: (n.relatedTickers ?? []).slice(0, 3).join(','),
        image: n.thumbnail?.resolutions?.find((r) => r.tag !== 'original')?.url ?? n.thumbnail?.resolutions?.[0]?.url ?? '',
    }));

async function fetchNews(query: string, count: number): Promise<MarketNewsArticle[]> {
    try {
        const res = await fetch(`${SEARCH_URL}?q=${encodeURIComponent(query)}&quotesCount=0&newsCount=${count}`, {
            headers: HEADERS,
            next: { revalidate: 300 },
        });
        if (!res.ok) return [];
        const json = await res.json();
        return mapNews(json.news ?? []);
    } catch (err) {
        console.error('Yahoo news failed:', err);
        return [];
    }
}

export async function getYahooNews(query?: string, count = 12): Promise<MarketNewsArticle[]> {
    if (query) return fetchNews(query, count);

    // General market news: merge a few topical queries so the newest stories surface first
    const batches = await Promise.all(['^GSPC', '^DJI', '^IXIC'].map((q) => fetchNews(q, 10)));
    const unique = new Map(batches.flat().map((a) => [a.url, a]));
    return [...unique.values()].sort((a, b) => b.datetime - a.datetime).slice(0, count);
}
