"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { BAND_COLOR, OVERLAY_COLORS, PriceChart, RSI_COLOR, SMA20_COLOR, SMA50_COLOR } from "@/components/PriceChart";
import { firstSharedDate, periodHighLow } from "@/lib/indicators";
import {
  INTERVAL_LABELS,
  INTERVAL_OPTIONS,
  MAX_YEARS,
  type ChartInterval,
  type ChartRange,
} from "@/lib/symbols";
import type { ChartPayload } from "@/lib/yahoo";

const QUICK_PICKS = [
  { label: "ABX.TO", hint: "Barrick" },
  { label: "AEM.TO", hint: "Agnico Eagle" },
  { label: "BRVO.V", hint: "Bravo Mining" },
  { label: "CNC.V", hint: "Canada Nickel" },
  { label: "GLD", hint: "Gold ETF" },
  { label: "CGL.TO", hint: "Gold ETF CAD" },
  { label: "^GSPC", hint: "S&P 500" },
  { label: "^GSPTSE", hint: "S&P/TSX" },
];

async function fetchChart(symbol: string, range: ChartRange, interval: ChartInterval): Promise<ChartPayload> {
  const response = await fetch(
    `/api/chart?symbol=${encodeURIComponent(symbol)}&range=${range}&interval=${interval}`,
  );
  const body = (await response.json()) as ChartPayload & { error?: string };
  if (!response.ok || body.error) {
    throw new Error(body.error || `${symbol} could not be loaded.`);
  }
  return body;
}

function formatPrice(value: number, currency: string) {
  return `${value.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${currency ? ` ${currency}` : ""}`;
}

function formatPct(value: number) {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

function periodClass(value: number) {
  if (value > 0) return "period-gain";
  if (value < 0) return "period-loss";
  return "period-flat";
}

export function StockApp() {
  const [symbolInput, setSymbolInput] = useState("ABX.TO");
  const [overlayInput, setOverlayInput] = useState("");
  const [range, setRange] = useState<ChartRange>("1y");
  const [yearsInput, setYearsInput] = useState("1");
  const [interval, setInterval] = useState<ChartInterval>("1d");
  const [primary, setPrimary] = useState<ChartPayload | null>(null);
  const [overlays, setOverlays] = useState<ChartPayload[]>([]);
  const [showSma20, setShowSma20] = useState(false);
  const [showSma50, setShowSma50] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [showBollinger, setShowBollinger] = useState(false);
  const [showRsi, setShowRsi] = useState(false);
  const [comparePercent, setComparePercent] = useState(false);
  const [status, setStatus] = useState("Enter a symbol to load delayed bars.");
  const [error, setError] = useState<string | null>(null);
  const [overlayError, setOverlayError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const compareStart = useMemo(() => {
    if (!primary || overlays.length === 0) return null;
    return firstSharedDate([primary.bars, ...overlays.map((item) => item.bars)]);
  }, [primary, overlays]);

  useEffect(() => {
    void loadPrimary("ABX.TO", "1y", "1d");
    // Load the default TSX mining chart once on first visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadPrimary(
    nextSymbol: string,
    nextRange: ChartRange = range,
    nextInterval: ChartInterval = interval,
  ) {
    setLoading(true);
    setError(null);
    setOverlayError(null);
    setStatus(`Loading ${nextSymbol}…`);
    try {
      const payload = await fetchChart(nextSymbol, nextRange, nextInterval);
      setPrimary(payload);
      setSymbolInput(payload.symbol);
      const refreshed: ChartPayload[] = [];
      for (const overlay of overlays) {
        try {
          refreshed.push(await fetchChart(overlay.symbol, nextRange, nextInterval));
        } catch (overlayLoadError) {
          setOverlayError(
            overlayLoadError instanceof Error ? overlayLoadError.message : `${overlay.symbol} could not be loaded.`,
          );
        }
      }
      setOverlays(refreshed);
      const fallbackNote = payload.resolvedFromFallback ? ` Resolved ${nextSymbol} to ${payload.symbol}.` : "";
      setStatus(
        `Loaded ${payload.symbol}. Last ${INTERVAL_LABELS[payload.interval].toLowerCase()} bar ${payload.lastBarDate}. Prices are delayed or previous-day, not live.${fallbackNote}`,
      );
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : `${nextSymbol} could not be loaded.`;
      setError(message);
      setStatus("The requested symbol could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  async function addOverlay(raw: string) {
    if (!primary) {
      setOverlayError("Load a primary symbol first.");
      return;
    }
    const symbol = raw.trim();
    if (!symbol) return;
    setOverlayError(null);
    try {
      const payload = await fetchChart(symbol, range, interval);
      if (payload.symbol === primary.symbol) {
        setOverlayError("That symbol is already the primary chart.");
        return;
      }
      if (overlays.some((item) => item.symbol === payload.symbol)) {
        setOverlayError(`${payload.symbol} is already on the chart.`);
        return;
      }
      setOverlays((current) => [...current, payload]);
      setOverlayInput("");
    } catch (loadError) {
      setOverlayError(loadError instanceof Error ? loadError.message : `${symbol} could not be loaded.`);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void loadPrimary(symbolInput, range, interval);
  }

  function onOverlaySubmit(event: FormEvent) {
    event.preventDefault();
    void addOverlay(overlayInput);
  }

  async function changeRange(nextRange: ChartRange) {
    setRange(nextRange);
    if (primary) await loadPrimary(primary.symbol, nextRange, interval);
  }

  async function changeInterval(nextInterval: ChartInterval) {
    setInterval(nextInterval);
    if (primary) await loadPrimary(primary.symbol, range, nextInterval);
  }

  async function applyYears() {
    const years = Number(yearsInput);
    if (!Number.isInteger(years) || years < 1 || years > MAX_YEARS) {
      setError(`Choose a whole number of years from 1 to ${MAX_YEARS}.`);
      return;
    }
    const nextRange = `${years}y` as ChartRange;
    setYearsInput(String(years));
    await changeRange(nextRange);
  }

  const yearsActive = range !== "30d" && range !== "ytd";
  const rangeStats = primary ? periodHighLow(primary.bars) : null;
  const comparisonRows = primary
    ? [primary, ...overlays].map((item) => ({
        symbol: item.symbol,
        name: item.name,
        start: item.periodStartClose,
        last: item.lastClose,
        currency: item.currency,
        change: item.periodChangePct,
        vsPrimary: item.symbol === primary.symbol ? 0 : item.periodChangePct - primary.periodChangePct,
      }))
    : [];

  return (
    <main className="page">
      <header className="hero">
        <p className="eyebrow">Free delayed market data</p>
        <h1>Stock Compare</h1>
        <p className="lede">
          Look up TSX, TSXV, US stocks, ETFs, and indexes. Bars come from Yahoo Finance with no API key.
          Prices are previous-day or delayed, not live, and this page is not for trading.
        </p>
      </header>

      <section className="banner" role="status">
        Delayed / previous-day data. The last bar can be an incomplete session. Nothing on this page is a live quote.
      </section>

      <form className="controls" onSubmit={onSubmit}>
        <label>
          Symbol
          <input
            value={symbolInput}
            onChange={(event) => setSymbolInput(event.target.value)}
            placeholder="ABX.TO, BRVO.V, GLD, ^GSPC"
            autoCapitalize="characters"
            spellCheck={false}
          />
        </label>
        <button type="submit" disabled={loading}>
          {loading ? "Loading…" : "Load chart"}
        </button>
      </form>

      <div className="picks">
        {QUICK_PICKS.map((pick) => (
          <button
            key={pick.label}
            type="button"
            className="chip"
            onClick={() => {
              setSymbolInput(pick.label);
              void loadPrimary(pick.label, range, interval);
            }}
          >
            {pick.label}
            <span>{pick.hint}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <div className="ranges" role="group" aria-label="Candle interval">
          {INTERVAL_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              className={option === interval ? "active" : ""}
              onClick={() => void changeInterval(option)}
            >
              {INTERVAL_LABELS[option]}
            </button>
          ))}
        </div>
        <div className="ranges" role="group" aria-label="Chart range">
          <button type="button" className={range === "30d" ? "active" : ""} onClick={() => void changeRange("30d")}>
            30 days
          </button>
          <button type="button" className={range === "ytd" ? "active" : ""} onClick={() => void changeRange("ytd")}>
            YTD
          </button>
        </div>
        <label className="years-control">
          Previous years
          <input
            type="number"
            min={1}
            max={MAX_YEARS}
            step={1}
            value={yearsInput}
            onChange={(event) => setYearsInput(event.target.value)}
          />
        </label>
        <button type="button" className={yearsActive ? "active" : ""} onClick={() => void applyYears()}>
          Show years
        </button>
        <label className="toggle">
          <input type="checkbox" checked={showSma20} onChange={(event) => setShowSma20(event.target.checked)} />
          SMA 20
        </label>
        <label className="toggle">
          <input type="checkbox" checked={showSma50} onChange={(event) => setShowSma50(event.target.checked)} />
          SMA 50
        </label>
      </div>

      <div className="toolbar study-bar">
        <label className="toggle">
          <input type="checkbox" checked={showVolume} onChange={(event) => setShowVolume(event.target.checked)} />
          Volume
        </label>
        <label className="toggle">
          <input type="checkbox" checked={showBollinger} onChange={(event) => setShowBollinger(event.target.checked)} />
          Bollinger
        </label>
        <label className="toggle">
          <input type="checkbox" checked={showRsi} onChange={(event) => setShowRsi(event.target.checked)} />
          RSI 14
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={comparePercent}
            disabled={overlays.length === 0}
            onChange={(event) => setComparePercent(event.target.checked)}
          />
          Compare as %
        </label>
      </div>

      <form className="controls overlay-form" onSubmit={onOverlaySubmit}>
        <label>
          Compare with
          <input
            value={overlayInput}
            onChange={(event) => setOverlayInput(event.target.value)}
            placeholder="GLD, CGL.TO, ^GSPC, AEM.TO"
            autoCapitalize="characters"
            spellCheck={false}
          />
        </label>
        <button type="submit">Add overlay</button>
      </form>

      {overlays.length > 0 && (
        <div className="overlay-list">
          {overlays.map((overlay) => (
            <button
              key={overlay.symbol}
              type="button"
              className="chip overlay"
              onClick={() => setOverlays((current) => current.filter((item) => item.symbol !== overlay.symbol))}
            >
              {overlay.symbol}
              <span>remove</span>
            </button>
          ))}
        </div>
      )}

      <p className="status">{status}</p>
      {error && <p className="error">{error}</p>}
      {overlayError && <p className="error">{overlayError}</p>}

      {primary && (
        <section className="quote">
          <div>
            <h2>
              {primary.symbol} <span className="quote-name">{primary.name}</span>
              <span className={`period-change ${periodClass(primary.periodChangePct)}`}>
                {formatPct(primary.periodChangePct)}
              </span>
            </h2>
            <p>
              {primary.exchange} · {primary.instrumentType} · {INTERVAL_LABELS[primary.interval]} · last close{" "}
              {formatPrice(primary.lastClose, primary.currency)} on {primary.lastBarDate} · {formatPct(primary.periodChangePct)}{" "}
              over {primary.rangeLabel} from {formatPrice(primary.periodStartClose, primary.currency)} on {primary.periodStartDate}
              {rangeStats
                ? ` · period high ${formatPrice(rangeStats.high, primary.currency)} · period low ${formatPrice(rangeStats.low, primary.currency)}`
                : ""}
            </p>
          </div>
        </section>
      )}

      {primary && (showSma20 || showSma50 || showBollinger || showRsi || overlays.length > 0 || comparePercent) && (
        <div className="legend">
          <span>
            <i style={{ background: "#3dbe8c" }} /> {comparePercent ? `${primary.symbol} %` : `${primary.symbol} candles`}
          </span>
          {showSma20 && !comparePercent && (
            <span>
              <i style={{ background: SMA20_COLOR }} /> SMA 20
            </span>
          )}
          {showSma50 && !comparePercent && (
            <span>
              <i style={{ background: SMA50_COLOR }} /> SMA 50
            </span>
          )}
          {showBollinger && !comparePercent && (
            <span>
              <i style={{ background: BAND_COLOR }} /> Bollinger
            </span>
          )}
          {showRsi && (
            <span>
              <i style={{ background: RSI_COLOR }} /> RSI 14
            </span>
          )}
          {overlays.map((overlay, index) => (
            <span key={overlay.symbol}>
              <i style={{ background: OVERLAY_COLORS[index % OVERLAY_COLORS.length] }} />{" "}
              {comparePercent ? `${overlay.symbol} %` : `${overlay.symbol} (indexed)`}
            </span>
          ))}
        </div>
      )}

      {overlays.length > 0 && primary && !comparePercent && (
        <p className="scale-note">
          Comparison scale: overlay lines use the left axis and are rebased to 100 on {compareStart ?? "the first shared date"}.
          A reading of 110 means that series is 10% above its close on that start date. The candlesticks and moving averages stay
          in {primary.currency || "native"} price on the right axis.
        </p>
      )}

      {overlays.length > 0 && primary && comparePercent && (
        <p className="scale-note">
          Percent comparison: every selected name starts at 0% on {compareStart ?? "the first shared date"}. A reading of +10%
          means that series is 10% above its close on that start date. Candles and price indicators are hidden in this view.
        </p>
      )}

      <div className={`chart-wrap${showVolume || showRsi ? " tall" : ""}`}>
        {primary ? (
          <PriceChart
            primary={primary}
            overlays={overlays}
            showSma20={showSma20}
            showSma50={showSma50}
            showVolume={showVolume}
            showBollinger={showBollinger}
            showRsi={showRsi}
            comparePercent={comparePercent && overlays.length > 0}
          />
        ) : (
          <div className="empty">Load a symbol to draw the candlestick chart.</div>
        )}
      </div>

      {comparisonRows.length > 1 && primary && (
        <section className="compare-table-wrap">
          <h3>Period comparison</h3>
          <p className="scale-note">
            Each row uses that name’s own first and last close in {primary.rangeLabel}. “Vs {primary.symbol}” is the difference in
            those period returns, in percentage points.
          </p>
          <table className="compare-table">
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Start close</th>
                <th>Last close</th>
                <th>Period</th>
                <th>Vs {primary.symbol}</th>
              </tr>
            </thead>
            <tbody>
              {comparisonRows.map((row) => (
                <tr key={row.symbol}>
                  <td>
                    {row.symbol}
                    <span>{row.name}</span>
                  </td>
                  <td>{formatPrice(row.start, row.currency)}</td>
                  <td>{formatPrice(row.last, row.currency)}</td>
                  <td className={periodClass(row.change)}>{formatPct(row.change)}</td>
                  <td className={row.symbol === primary.symbol ? "period-flat" : periodClass(row.vsPrimary)}>
                    {row.symbol === primary.symbol ? "—" : `${row.vsPrimary > 0 ? "+" : ""}${row.vsPrimary.toFixed(2)} pp`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <details className="study-notes">
        <summary>What the chart tools show</summary>
        <p>Hover a candle to read that bar’s open, high, low, close, and volume. These are delayed bars, not a live quote.</p>
        <p>Volume bars show how many shares traded in each bar. Taller bars mean more activity in that session, week, or month.</p>
        <p>SMA 20 and SMA 50 are average closes over the last 20 and 50 bars. They smooth the path so a trend is easier to see.</p>
        <p>Bollinger Bands sit two standard deviations above and below the 20-bar average. Wider bands mean the recent closes have been more spread out.</p>
        <p>RSI 14 compares recent up closes with recent down closes on a 0 to 100 scale. Readings above 70 or below 30 are often treated as stretched, not as a trade signal.</p>
        <p>Compare as % puts every selected name on one percent scale from the same start date, so a stock, ETF, and index can be lined up even when their prices differ.</p>
      </details>

      <footer className="notes">
        <p>
          Symbol tips: TSX names use <code>.TO</code> (ABX.TO), TSXV names use <code>.V</code> (BRVO.V). A bare ticker is tried as
          a US listing, then <code>.TO</code>, then <code>.V</code>. Indexes include <code>^GSPC</code> and <code>^GSPTSE</code>.
          Share classes such as TECK.B.TO are mapped to Yahoo’s TECK-B.TO form.
        </p>
        <p>
          The title percent is the change from the first close to the last close in the selected period. Weekly and monthly
          candles are built from delayed daily bars. Previous years can be set from 1 to {MAX_YEARS}.
        </p>
        <p>
          Limits: Yahoo’s free chart feed is unofficial and can omit or delay some listings. Junior TSXV names that have moved,
          halted, or never appeared on Yahoo will show a load error here. A 30-day window has fewer than 50 daily bars, so SMA 50
          uses earlier history and may start after the left edge if that history is missing. Stooq was unreachable from this
          environment, so it is not used as a fallback.
        </p>
      </footer>
    </main>
  );
}
