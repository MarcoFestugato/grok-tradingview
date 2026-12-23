import {
  fallbackSymbols,
  fetchStartUnix,
  isChartInterval,
  isChartRange,
  isSafeSymbol,
  normalizeSymbol,
  rangeLabel,
  visibleStartDate,
  type ChartInterval,
  type ChartRange,
} from "./symbols";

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
  interval: ChartInterval;
  range: ChartRange;
  rangeLabel: string;
  lastBarDate: string;
  lastClose: number;
  previousClose: number | null;
  periodStartDate: string;
  periodStartClose: number;
  periodChangePct: number;
  bars: DailyBar[];
  smaBars: DailyBar[];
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

function weekStart(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  const day = date.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function aggregateBars(bars: DailyBar[], interval: ChartInterval): DailyBar[] {
  if (interval === "1d") return bars;
  const groups = new Map<string, DailyBar[]>();
  for (const bar of bars) {
    const key = interval === "1wk" ? weekStart(bar.time) : bar.time.slice(0, 7);
    const list = groups.get(key);
    if (list) list.push(bar);
    else groups.set(key, [bar]);
  }
  return [...groups.values()].map((group) => {
    const volumes = group.map((bar) => bar.volume).filter((value): value is number => value !== null);
    return {
      time: group[group.length - 1].time,
      open: group[0].open,
      high: Math.max(...group.map((bar) => bar.high)),
      low: Math.min(...group.map((bar) => bar.low)),
      close: group[group.length - 1].close,
      volume: volumes.length ? volumes.reduce((sum, value) => sum + value, 0) : null,
    };
  });
}

async function fetchYahooChart(symbol: string, period1: number, period2: number): Promise<unknown> {
  let lastError: Error | null = null;
  for (const host of YAHOO_HOSTS) {
    const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&period1=${period1}&period2=${period2}&events=div%2Csplit`;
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

function parseDailyBars(body: unknown, resolved: string): { meta: Record<string, unknown>; bars: DailyBar[] } {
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
  return { meta, bars };
}

function buildPayload(
  requested: string,
  resolved: string,
  meta: Record<string, unknown>,
  dailyBars: DailyBar[],
  range: ChartRange,
  interval: ChartInterval,
  usedFallback: boolean,
): ChartPayload {
  const aggregated = aggregateBars(dailyBars, interval);
  const startDate = visibleStartDate(range);
  const visible = aggregated.filter((bar) => bar.time >= startDate);
  const bars = visible.length > 0 ? visible : aggregated.slice(-1);
  const first = bars[0];
  const last = bars[bars.length - 1];
  const previous = bars.length > 1 ? bars[bars.length - 2].close : asNumber(meta.chartPreviousClose);
  const periodChangePct = first.close === 0 ? 0 : ((last.close - first.close) / first.close) * 100;

  return {
    requested,
    symbol: typeof meta.symbol === "string" ? meta.symbol : resolved,
    name: String(meta.longName || meta.shortName || resolved),
    exchange: String(meta.fullExchangeName || meta.exchangeName || ""),
    currency: String(meta.currency || ""),
    instrumentType: String(meta.instrumentType || ""),
    interval,
    range,
    rangeLabel: rangeLabel(range),
    lastBarDate: last.time,
    lastClose: last.close,
    previousClose: previous,
    periodStartDate: first.time,
    periodStartClose: first.close,
    periodChangePct,
    bars,
    smaBars: aggregated,
    resolvedFromFallback: usedFallback,
  };
}

export async function loadChart(rawSymbol: string, range: ChartRange, interval: ChartInterval): Promise<ChartPayload> {
  const requested = normalizeSymbol(rawSymbol);
  if (!requested || !isSafeSymbol(requested)) {
    throw new Error("Enter a ticker such as ABX.TO, BRVO.V, GLD, or ^GSPC.");
  }
  if (!isChartRange(range) || !isChartInterval(interval)) {
    throw new Error("Choose a supported range and candle interval.");
  }

  const cacheKey = `${requested}|${range}|${interval}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > Date.now()) return hit.payload;

  const period2 = Math.floor(Date.now() / 1000) + 24 * 3600;
  const period1 = fetchStartUnix(range, interval);
  const candidates = fallbackSymbols(requested);
  let lastError = "Symbol could not be loaded.";

  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    if (!isSafeSymbol(candidate)) continue;
    try {
      const body = await fetchYahooChart(candidate, period1, period2);
      const { meta, bars } = parseDailyBars(body, candidate);
      const payload = buildPayload(rawSymbol.trim().toUpperCase(), candidate, meta, bars, range, interval, i > 0);
      cache.set(cacheKey, { expires: Date.now() + CACHE_MS, payload });
      cache.set(`${payload.symbol}|${range}|${interval}`, { expires: Date.now() + CACHE_MS, payload });
      return payload;
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
    }
  }

  throw new Error(`${requested}: ${lastError}`);
}
