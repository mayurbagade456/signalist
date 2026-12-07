// Non-stock instruments (commodities, forex, crypto) that Yahoo Finance serves under special symbols.

export type Instrument = {
    symbol: string; // Yahoo Finance symbol
    name: string;
    type: string;
    exchange: string;
    keywords: string[]; // what people type: XAUUSD, gold, ...
    tradingView?: string; // symbol for TradingView widgets
};

export const INSTRUMENTS: Instrument[] = [
    // Commodities. Spot gold/silver are not on Yahoo, so the front-month futures stand in for XAUUSD/XAGUSD.
    { symbol: 'GC=F', name: 'Gold (XAU/USD)', type: 'Commodity', exchange: 'COMEX', keywords: ['xauusd', 'xau', 'gold'], tradingView: 'OANDA:XAUUSD' },
    { symbol: 'SI=F', name: 'Silver (XAG/USD)', type: 'Commodity', exchange: 'COMEX', keywords: ['xagusd', 'xag', 'silver'], tradingView: 'OANDA:XAGUSD' },
    { symbol: 'PL=F', name: 'Platinum', type: 'Commodity', exchange: 'NYMEX', keywords: ['xptusd', 'platinum'], tradingView: 'OANDA:XPTUSD' },
    { symbol: 'HG=F', name: 'Copper', type: 'Commodity', exchange: 'COMEX', keywords: ['copper'], tradingView: 'COMEX:HG1!' },
    { symbol: 'CL=F', name: 'Crude Oil (WTI)', type: 'Commodity', exchange: 'NYMEX', keywords: ['oil', 'crude', 'wti', 'usoil'], tradingView: 'NYMEX:CL1!' },
    { symbol: 'BZ=F', name: 'Brent Crude Oil', type: 'Commodity', exchange: 'ICE', keywords: ['brent', 'ukoil'], tradingView: 'NYMEX:BZ1!' },
    { symbol: 'NG=F', name: 'Natural Gas', type: 'Commodity', exchange: 'NYMEX', keywords: ['gas', 'natgas', 'natural gas'], tradingView: 'NYMEX:NG1!' },

    // Forex
    { symbol: 'EURUSD=X', name: 'EUR / USD', type: 'Forex', exchange: 'FX', keywords: ['eurusd', 'euro'], tradingView: 'FX:EURUSD' },
    { symbol: 'GBPUSD=X', name: 'GBP / USD', type: 'Forex', exchange: 'FX', keywords: ['gbpusd', 'pound', 'cable'], tradingView: 'FX:GBPUSD' },
    { symbol: 'JPY=X', name: 'USD / JPY', type: 'Forex', exchange: 'FX', keywords: ['usdjpy', 'yen'], tradingView: 'FX:USDJPY' },
    { symbol: 'AUDUSD=X', name: 'AUD / USD', type: 'Forex', exchange: 'FX', keywords: ['audusd', 'aussie'], tradingView: 'FX:AUDUSD' },
    { symbol: 'USDCAD=X', name: 'USD / CAD', type: 'Forex', exchange: 'FX', keywords: ['usdcad', 'loonie'], tradingView: 'FX:USDCAD' },
    { symbol: 'USDCHF=X', name: 'USD / CHF', type: 'Forex', exchange: 'FX', keywords: ['usdchf', 'franc'], tradingView: 'FX:USDCHF' },
    { symbol: 'NZDUSD=X', name: 'NZD / USD', type: 'Forex', exchange: 'FX', keywords: ['nzdusd', 'kiwi'], tradingView: 'FX:NZDUSD' },
    { symbol: 'EURGBP=X', name: 'EUR / GBP', type: 'Forex', exchange: 'FX', keywords: ['eurgbp'], tradingView: 'FX:EURGBP' },
    { symbol: 'EURJPY=X', name: 'EUR / JPY', type: 'Forex', exchange: 'FX', keywords: ['eurjpy'], tradingView: 'FX:EURJPY' },
    { symbol: 'GBPJPY=X', name: 'GBP / JPY', type: 'Forex', exchange: 'FX', keywords: ['gbpjpy'], tradingView: 'FX:GBPJPY' },
    { symbol: 'INR=X', name: 'USD / INR', type: 'Forex', exchange: 'FX', keywords: ['usdinr', 'rupee', 'inr'], tradingView: 'FX_IDC:USDINR' },

    // Crypto
    { symbol: 'BTC-USD', name: 'Bitcoin', type: 'Crypto', exchange: 'Crypto', keywords: ['btcusd', 'btc', 'bitcoin'], tradingView: 'COINBASE:BTCUSD' },
    { symbol: 'ETH-USD', name: 'Ethereum', type: 'Crypto', exchange: 'Crypto', keywords: ['ethusd', 'eth', 'ethereum'], tradingView: 'COINBASE:ETHUSD' },
    { symbol: 'SOL-USD', name: 'Solana', type: 'Crypto', exchange: 'Crypto', keywords: ['solusd', 'sol', 'solana'], tradingView: 'COINBASE:SOLUSD' },
    { symbol: 'XRP-USD', name: 'XRP', type: 'Crypto', exchange: 'Crypto', keywords: ['xrpusd', 'xrp', 'ripple'], tradingView: 'BITSTAMP:XRPUSD' },
    { symbol: 'BNB-USD', name: 'BNB', type: 'Crypto', exchange: 'Crypto', keywords: ['bnbusd', 'bnb', 'binance'], tradingView: 'BINANCE:BNBUSDT' },
    { symbol: 'DOGE-USD', name: 'Dogecoin', type: 'Crypto', exchange: 'Crypto', keywords: ['dogeusd', 'doge', 'dogecoin'], tradingView: 'COINBASE:DOGEUSD' },
];

const normalize = (value: string) => value.toLowerCase().replace(/[\s/_-]/g, '');

export function searchInstruments(query: string): Stock[] {
    const q = normalize(query);
    if (!q) return [];

    return INSTRUMENTS.filter(
        (i) =>
            normalize(i.symbol).includes(q) ||
            normalize(i.name).includes(q) ||
            i.keywords.some((k) => normalize(k).includes(q))
    ).map(({ symbol, name, type, exchange }) => ({ symbol, name, type, exchange }));
}

// Shown in the search box before typing, next to the popular stocks
export const FEATURED_INSTRUMENT_SYMBOLS = ['GC=F', 'SI=F', 'BTC-USD', 'EURUSD=X'];

export function featuredInstruments(): Stock[] {
    return FEATURED_INSTRUMENT_SYMBOLS.flatMap((symbol) => {
        const i = INSTRUMENTS.find((x) => x.symbol === symbol);
        return i ? [{ symbol: i.symbol, name: i.name, type: i.type, exchange: i.exchange }] : [];
    });
}

export const isForex = (symbol: string) => symbol.toUpperCase().endsWith('=X');
export const isCommodity = (symbol: string) => symbol.toUpperCase().endsWith('=F');
export const isCrypto = (symbol: string) => /-USD$/i.test(symbol);
export const isIndex = (symbol: string) => symbol.startsWith('^');

// Company profile and financials only exist for listed companies and funds
export const hasCompanyData = (symbol: string) => !isForex(symbol) && !isCommodity(symbol) && !isCrypto(symbol) && !isIndex(symbol);

// TradingView widgets need an exchange prefix for most listings (e.g. NASDAQ:MSFT)
export function toTradingViewSymbol(symbol: string, exchange?: string): string {
    const upper = symbol.toUpperCase();
    if (upper.includes(':')) return upper;

    const known = INSTRUMENTS.find((i) => i.symbol === upper);
    if (known?.tradingView) return known.tradingView;
    if (isForex(upper)) return `FX:${upper.replace('=X', '')}`;
    if (isCrypto(upper)) return `COINBASE:${upper.replace('-', '')}`;
    if (isIndex(upper)) return upper.slice(1);

    if (!exchange) return upper;
    if (/nasdaq/i.test(exchange)) return `NASDAQ:${upper}`;
    if (/nysearca|nyse arca/i.test(exchange)) return `AMEX:${upper}`;
    if (/nyse/i.test(exchange)) return `NYSE:${upper}`;
    return upper;
}
