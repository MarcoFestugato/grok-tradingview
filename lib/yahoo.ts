import { fallbackSymbols, isSafeSymbol, normalizeSymbol, type ChartRange } from "./symbols";

const YAHOO_HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"] as const;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

export type DailyBar = {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number | null;
};

export type ChartPayload = {
  requested: string;
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  instrumentType: string;
  lastBarDate: string;
  lastClose: number;
  previousClose: number | null;
  bars: DailyBar[];
  resolvedFromFallback: boolean;
};

type CacheEntry = { expires: number; payload: ChartPayload };
const cache = new Map<string, CacheEntry>();
const CACHE_MS = 5 * 60 * 1000;

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function barDate(unixSeconds: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(unixSeconds * 1000));
}

async function fetchYahooChart(symbol: string, range: ChartRange): Promise<unknown> {
  let lastError: Error | null = null;
  for (const host of YAHOO_HOSTS) {
    const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=${range}&events=div%2Csplit`;
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/json",
        },
        cache: "no-store",
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        const description =
          body && typeof body === "object" && "chart" in body
            ? String((body as { chart?: { error?: { description?: string } } }).chart?.error?.description ?? response.status)
            : `HTTP ${response.status}`;
        lastError = new Error(description);
        if (response.status === 404) throw lastError;
        continue;
      }
      return body;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error("Yahoo Finance request failed");
      if (lastError.message.toLowerCase().includes("no data") || lastError.message.toLowerCase().includes("delisted")) {
        throw lastError;
      }
    }
  }
  throw lastError ?? new Error("Yahoo Finance request failed");
}

function parseChart(requested: string, resolved: string, body: unknown, usedFallback: boolean): ChartPayload {
  const chart = (body as { chart?: { result?: unknown[]; error?: { description?: string } } })?.chart;
  if (chart?.error?.description) {
    throw new Error(chart.error.description);
  }
  const result = Array.isArray(chart?.result) ? chart.result[0] : null;
  if (!result || typeof result !== "object") {
    throw new Error(`No data found for ${resolved}`);
  }

  const row = result as {
    meta?: Record<string, unknown>;
    timestamp?: number[];
    indicators?: { quote?: Array<Record<string, unknown[]>> };
  };
  const meta = row.meta ?? {};
  const timestamps = row.timestamp ?? [];
  const quote = row.indicators?.quote?.[0] ?? {};
  const timeZone = typeof meta.exchangeTimezoneName === "string" ? meta.exchangeTimezoneName : "America/Toronto";

  const bars: DailyBar[] = [];
  for (let i = 0; i < timestamps.length; i += 1) {
    const open = asNumber(quote.open?.[i]);
    const high = asNumber(quote.high?.[i]);
    const low = asNumber(quote.low?.[i]);
    const close = asNumber(quote.close?.[i]);
    if (open === null || high === null || low === null || close === null) continue;
    bars.push({
      time: barDate(timestamps[i], timeZone),
      open,
      high,
      low,
      close,
      volume: asNumber(quote.volume?.[i]),
    });
  }

  if (bars.length === 0) {
    throw new Error(`No daily bars returned for ${resolved}`);
  }

  const last = bars[bars.length - 1];
  const previous = bars.length > 1 ? bars[bars.length - 2].close : asNumber(meta.chartPreviousClose);

  return {
    requested,
    symbol: typeof meta.symbol === "string" ? meta.symbol : resolved,
    name: String(meta.longName || meta.shortName || resolved),
    exchange: String(meta.fullExchangeName || meta.exchangeName || ""),
    currency: String(meta.currency || ""),
    instrumentType: String(meta.instrumentType || ""),
    lastBarDate: last.time,
    lastClose: last.close,
    previousClose: previous,
    bars,
    resolvedFromFallback: usedFallback,
  };
}

export async function loadChart(rawSymbol: string, range: ChartRange): Promise<ChartPayload> {
  const requested = normalizeSymbol(rawSymbol);
  if (!requested || !isSafeSymbol(requested)) {
    throw new Error("Enter a ticker such as ABX.TO, BRVO.V, GLD, or ^GSPC.");
  }

  const cacheKey = `${requested}|${range}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > Date.now()) return hit.payload;

  const candidates = fallbackSymbols(requested);
  let lastError = "Symbol could not be loaded.";

  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    if (!isSafeSymbol(candidate)) continue;
    try {
      const body = await fetchYahooChart(candidate, range);
      const payload = parseChart(rawSymbol.trim().toUpperCase(), candidate, body, i > 0);
      cache.set(cacheKey, { expires: Date.now() + CACHE_MS, payload });
      cache.set(`${payload.symbol}|${range}`, { expires: Date.now() + CACHE_MS, payload });
      return payload;
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
    }
  }

  throw new Error(`${requested}: ${lastError}`);
}
