export const NAV_ITEMS = [
    { href: '/', label: 'Dashboard' },
    { href: '/search', label: 'Search' },
    { href: '/watchlist', label: 'Watchlist' },
    { href: '/alerts', label: 'Alerts' },
];

// TradingView Charts
export const CANDLE_CHART_WIDGET_CONFIG = (symbol: string) => ({
    allow_symbol_change: false,
    calendar: false,
    details: false,
    hide_side_toolbar: true,
    hide_top_toolbar: false,
    hide_legend: false,
    hide_volume: false,
    hotlist: false,
    interval: 'D',
    locale: 'en',
    save_image: false,
    style: 1,
    symbol: symbol.toUpperCase(),
    theme: 'dark',
    timezone: 'Etc/UTC',
    backgroundColor: '#141414',
    gridColor: '#141414',
    watchlist: [],
    withdateranges: false,
    compareSymbols: [],
    studies: [],
    width: '100%',
    height: 600,
});

export const BASELINE_WIDGET_CONFIG = (symbol: string) => ({
    allow_symbol_change: false,
    calendar: false,
    details: false,
    hide_side_toolbar: true,
    hide_top_toolbar: false,
    hide_legend: false,
    hide_volume: false,
    hotlist: false,
    interval: 'D',
    locale: 'en',
    save_image: false,
    style: 10,
    symbol: symbol.toUpperCase(),
    theme: 'dark',
    timezone: 'Etc/UTC',
    backgroundColor: '#141414',
    gridColor: '#141414',
    watchlist: [],
    withdateranges: false,
    compareSymbols: [],
    studies: [],
    width: '100%',
    height: 600,
});

export const TECHNICAL_ANALYSIS_WIDGET_CONFIG = (symbol: string) => ({
    symbol: symbol.toUpperCase(),
    colorTheme: 'dark',
    isTransparent: 'true',
    locale: 'en',
    width: '100%',
    height: 400,
    interval: '1h',
    largeChartUrl: '',
});

export const COMPANY_PROFILE_WIDGET_CONFIG = (symbol: string) => ({
    symbol: symbol.toUpperCase(),
    colorTheme: 'dark',
    isTransparent: 'true',
    locale: 'en',
    width: '100%',
    height: 440,
});

export const COMPANY_FINANCIALS_WIDGET_CONFIG = (symbol: string) => ({
    symbol: symbol.toUpperCase(),
    colorTheme: 'dark',
    isTransparent: 'true',
    locale: 'en',
    width: '100%',
    height: 464,
    displayMode: 'regular',
    largeChartUrl: '',
});

export const POPULAR_STOCK_SYMBOLS = [
    // Tech Giants (the big technology companies)
    'AAPL',
    'MSFT',
    'GOOGL',
    'AMZN',
    'TSLA',
    'META',
    'NVDA',
    'NFLX',
    'ORCL',
    'CRM',

    // Growing Tech Companies
    'ADBE',
    'INTC',
    'AMD',
    'PYPL',
    'UBER',
    'ZOOM',
    'SPOT',
    'SQ',
    'SHOP',
    'ROKU',

    // Newer Tech Companies
    'SNOW',
    'PLTR',
    'COIN',
    'RBLX',
    'DDOG',
    'CRWD',
    'NET',
    'OKTA',
    'TWLO',
    'ZM',

    // Consumer & Delivery Apps
    'DOCU',
    'PTON',
    'PINS',
    'SNAP',
    'LYFT',
    'DASH',
    'ABNB',
    'RIVN',
    'LCID',
    'NIO',

    // International Companies
    'XPEV',
    'LI',
    'BABA',
    'JD',
    'PDD',
    'TME',
    'BILI',
    'DIDI',
    'GRAB',
    'SE',
];

export const MARKET_SUMMARY_GROUPS = [
    {
        label: 'Indices',
        items: [
            { symbol: '^GSPC', name: 'S&P 500', tag: '500' },
            { symbol: '^IXIC', name: 'Nasdaq', tag: 'COMP' },
            { symbol: '^DJI', name: 'Dow 30', tag: '30' },
            { symbol: '^RUT', name: 'Russell 2000', tag: 'RUT' },
            { symbol: '^VIX', name: 'VIX', tag: 'VIX' },
            { symbol: '^NSEI', name: 'Nifty 50', tag: 'IN' },
        ],
    },
    {
        label: 'Crypto',
        items: [
            { symbol: 'BTC-USD', name: 'Bitcoin', tag: 'BTC' },
            { symbol: 'ETH-USD', name: 'Ethereum', tag: 'ETH' },
            { symbol: 'SOL-USD', name: 'Solana', tag: 'SOL' },
            { symbol: 'XRP-USD', name: 'XRP', tag: 'XRP' },
            { symbol: 'BNB-USD', name: 'BNB', tag: 'BNB' },
            { symbol: 'DOGE-USD', name: 'Dogecoin', tag: 'DOGE' },
        ],
    },
    {
        label: 'Forex',
        items: [
            { symbol: 'EURUSD=X', name: 'EUR / USD', tag: 'EUR' },
            { symbol: 'GBPUSD=X', name: 'GBP / USD', tag: 'GBP' },
            { symbol: 'JPY=X', name: 'USD / JPY', tag: 'JPY' },
            { symbol: 'INR=X', name: 'USD / INR', tag: 'INR' },
            { symbol: 'AUDUSD=X', name: 'AUD / USD', tag: 'AUD' },
            { symbol: 'USDCAD=X', name: 'USD / CAD', tag: 'CAD' },
        ],
    },
    {
        label: 'Commodities',
        items: [
            { symbol: 'GC=F', name: 'Gold (XAU/USD)', tag: 'XAU' },
            { symbol: 'CL=F', name: 'Crude Oil', tag: 'WTI' },
            { symbol: 'SI=F', name: 'Silver (XAG/USD)', tag: 'XAG' },
            { symbol: 'NG=F', name: 'Natural Gas', tag: 'GAS' },
            { symbol: 'HG=F', name: 'Copper', tag: 'CU' },
            { symbol: 'PL=F', name: 'Platinum', tag: 'XPT' },
        ],
    },
] as const;

export const TOP_STOCK_SYMBOLS = ['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'TSLA', 'META', 'NVDA', 'NFLX', 'ORCL', 'CRM'];
