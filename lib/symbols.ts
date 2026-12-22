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

export const RANGE_OPTIONS = ["3mo", "6mo", "1y", "2y", "5y"] as const;
export type ChartRange = (typeof RANGE_OPTIONS)[number];

export function isChartRange(value: string): value is ChartRange {
  return (RANGE_OPTIONS as readonly string[]).includes(value);
}
