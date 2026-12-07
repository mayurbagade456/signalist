import TradingViewWidget from "@/components/TradingViewWidget";
import WatchlistButton from "@/components/WatchlistButton";
import MarketChart from "@/components/MarketChart";
import PriceAlertCard from "@/components/PriceAlertCard";
import SignalsPanel from "@/components/SignalsPanel";
import { SymbolBadge } from "@/components/WatchlistCards";
import {
  CANDLE_CHART_WIDGET_CONFIG,
  BASELINE_WIDGET_CONFIG,
  TECHNICAL_ANALYSIS_WIDGET_CONFIG,
  COMPANY_PROFILE_WIDGET_CONFIG,
  COMPANY_FINANCIALS_WIDGET_CONFIG,
} from "@/lib/constants";
import { getQuote } from "@/lib/market-data";
import { hasCompanyData, toTradingViewSymbol } from "@/lib/instruments";
import { cn, formatMarketValue } from "@/lib/utils";

const compact = (value?: number) =>
  value ? new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value) : "—";

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-xl bg-white/[0.03] px-4 py-3">
    <div className="text-xs text-gray-500">{label}</div>
    <div className="mt-1 font-medium text-gray-100">{value}</div>
  </div>
);

export default async function StockDetails({ params }: StockDetailsPageProps) {
  const { symbol: rawSymbol } = await params;
  const symbol = decodeURIComponent(rawSymbol);
  const quote = await getQuote(symbol);
  const tvSymbol = toTradingViewSymbol(symbol, quote?.exchange);
  const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;
  const up = (quote?.changePercent ?? 0) >= 0;

  return (
    <div className="space-y-8">
      <header className="surface flex flex-col gap-6 p-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <SymbolBadge symbol={symbol.toUpperCase()} className="h-14 w-14 rounded-2xl text-lg" />
          <div>
            <h1 className="text-2xl font-semibold text-gray-100">{quote?.name ?? symbol.toUpperCase()}</h1>
            <p className="text-sm text-gray-500">
              {symbol.toUpperCase()}
              {quote?.exchange ? ` · ${quote.exchange}` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-6">
          {quote && (
            <div className="md:text-right">
              <div className="text-3xl font-semibold tracking-tight text-gray-100">{formatMarketValue(symbol, quote.price)}</div>
              <div className={cn("text-sm font-medium", up ? "text-up" : "text-down")}>
                {up ? "+" : ""}
                {quote.change.toFixed(2)} ({up ? "+" : ""}
                {quote.changePercent.toFixed(2)}%)
              </div>
            </div>
          )}
          <div className="w-56 shrink-0">
            <WatchlistButton symbol={symbol.toUpperCase()} company={quote?.name ?? symbol.toUpperCase()} />
          </div>
        </div>
      </header>

      <SignalsPanel symbol={symbol.toUpperCase()} />

      <section className="grid grid-cols-1 gap-8 xl:grid-cols-3">
        <div className="flex flex-col gap-8 xl:col-span-2">
          <div className="surface p-5">
            <MarketChart symbol={symbol} />
          </div>

          <TradingViewWidget
            title="Advanced chart"
            scriptUrl={`${scriptUrl}advanced-chart.js`}
            config={CANDLE_CHART_WIDGET_CONFIG(tvSymbol)}
            className="custom-chart"
            height={600}
          />

          <TradingViewWidget
            title="Baseline view"
            scriptUrl={`${scriptUrl}advanced-chart.js`}
            config={BASELINE_WIDGET_CONFIG(tvSymbol)}
            className="custom-chart"
            height={600}
          />
        </div>

        <div className="flex flex-col gap-8">
          {quote && (
            <div className="surface p-5">
              <h2 className="mb-4 text-lg font-semibold text-gray-100">Key stats</h2>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Previous close" value={formatMarketValue(symbol, quote.previousClose)} />
                <Stat label="Volume" value={compact(quote.volume)} />
                <Stat label="Day low" value={quote.dayLow ? formatMarketValue(symbol, quote.dayLow) : "—"} />
                <Stat label="Day high" value={quote.dayHigh ? formatMarketValue(symbol, quote.dayHigh) : "—"} />
              </div>
            </div>
          )}

          <PriceAlertCard symbol={symbol.toUpperCase()} name={quote?.name ?? symbol.toUpperCase()} price={quote?.price} />

          <TradingViewWidget
            title="TradingView technical analysis"
            scriptUrl={`${scriptUrl}technical-analysis.js`}
            config={TECHNICAL_ANALYSIS_WIDGET_CONFIG(tvSymbol)}
            height={400}
          />

          {hasCompanyData(symbol) && (<>
          <TradingViewWidget
            title="Company profile"
            scriptUrl={`${scriptUrl}company-profile.js`}
            config={COMPANY_PROFILE_WIDGET_CONFIG(tvSymbol)}
            height={440}
          />

          <TradingViewWidget
            title="Financials"
            scriptUrl={`${scriptUrl}financials.js`}
            config={COMPANY_FINANCIALS_WIDGET_CONFIG(tvSymbol)}
            height={464}
          />
          </>)}
        </div>
      </section>
    </div>
  );
}
