const ALIASES: Record<string, string> = {
  SPX: "^GSPC",
  "^SPX": "^GSPC",
  GSPC: "^GSPC",
  "S&P": "^GSPC",
  "S&P500": "^GSPC",
  SP500: "^GSPC",
  INX: "^GSPC",
  "^GSPC": "^GSPC",
  TSX: "^GSPTSE",
  "^TSX": "^GSPTSE",
  GSPTSE: "^GSPTSE",
  "^GSPTSE": "^GSPTSE",
  DJI: "^DJI",
  "^DJI": "^DJI",
  IXIC: "^IXIC",
  NASDAQ: "^IXIC",
  "^IXIC": "^IXIC",
  NDX: "^NDX",
  "^NDX": "^NDX",
  VIX: "^VIX",
  "^VIX": "^VIX",
  RUT: "^RUT",
  "^RUT": "^RUT",
};

const SYMBOL_RE = /^[\^A-Z0-9][\^A-Z0-9.=-]{0,23}$/;

export function normalizeSymbol(raw: string): string {
  let symbol = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!symbol) return "";

  if (symbol.startsWith("TSX:")) {
    const rest = symbol.slice(4);
    symbol = rest.includes(".") ? rest : `${rest}.TO`;
  } else if (symbol.startsWith("TSXV:") || symbol.startsWith("CVE:")) {
    const rest = symbol.split(":")[1] ?? "";
    symbol = rest.endsWith(".V") ? rest : `${rest}.V`;
  } else if (symbol.startsWith("NYSE:") || symbol.startsWith("NASDAQ:")) {
    symbol = symbol.split(":")[1] ?? "";
  }

  // Yahoo writes Canadian share classes with a dash: TECK.B.TO -> TECK-B.TO
  symbol = symbol.replace(/\.([A-Z0-9]{1,2})\.(TO|V|CN|NE)$/i, "-$1.$2");

  if (ALIASES[symbol]) return ALIASES[symbol];
  return symbol;
}

export function isSafeSymbol(symbol: string): boolean {
  return SYMBOL_RE.test(symbol);
}

export function fallbackSymbols(symbol: string): string[] {
  if (symbol.startsWith("^") || symbol.includes(".") || symbol.includes("=") || symbol.includes("-")) {
    return [symbol];
  }
  return [symbol, `${symbol}.TO`, `${symbol}.V`];
}

export const INTERVAL_OPTIONS = ["1d", "1wk", "1mo"] as const;
export type ChartInterval = (typeof INTERVAL_OPTIONS)[number];

export const INTERVAL_LABELS: Record<ChartInterval, string> = {
  "1d": "Daily",
  "1wk": "Weekly",
  "1mo": "Monthly",
};

export function isChartInterval(value: string): value is ChartInterval {
  return (INTERVAL_OPTIONS as readonly string[]).includes(value);
}

export const MAX_YEARS = 20;
export type ChartRange = "30d" | "ytd" | `${number}y`;

export function isChartRange(value: string): value is ChartRange {
  if (value === "30d" || value === "ytd") return true;
  const match = /^([1-9]|1[0-9]|20)y$/.exec(value);
  return Boolean(match);
}

export function yearsFromRange(range: ChartRange): number | null {
  if (range === "30d" || range === "ytd") return null;
  return Number(range.slice(0, -1));
}

export function rangeLabel(range: ChartRange): string {
  if (range === "30d") return "the last 30 days";
  if (range === "ytd") return "year to date";
  const years = yearsFromRange(range);
  return years === 1 ? "the previous 1 year" : `the previous ${years} years`;
}

export function lookbackDays(interval: ChartInterval): number {
  if (interval === "1mo") return 31 * 60;
  if (interval === "1wk") return 7 * 60;
  return 90;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function visibleStartDate(range: ChartRange, asOf: Date = new Date()): string {
  if (range === "30d") {
    const start = new Date(asOf);
    start.setUTCDate(start.getUTCDate() - 30);
    return isoDate(start);
  }
  if (range === "ytd") {
    return `${asOf.getUTCFullYear()}-01-01`;
  }
  const years = yearsFromRange(range) ?? 1;
  const start = new Date(asOf);
  start.setUTCFullYear(start.getUTCFullYear() - years);
  return isoDate(start);
}

export function fetchStartUnix(range: ChartRange, interval: ChartInterval, asOf: Date = new Date()): number {
  const visible = visibleStartDate(range, asOf);
  const start = new Date(`${visible}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - lookbackDays(interval));
  return Math.floor(start.getTime() / 1000);
}
