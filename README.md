# Stock Compare

A simple browser page for looking up and comparing delayed stock data. Focus is Canadian listings on the TSX (`.TO`) and TSXV (`.V`), mining names, gold ETFs, and indexes such as the S&P 500.

## What it does

- Candlestick chart for one symbol
- Daily, weekly, and monthly candles
- Range: last 30 days, year to date, or a chosen number of previous years
- Title shows the selected period’s percent change, green for a gain and red for a loss
- Toggle SMA 20 and SMA 50
- Overlay another company, ETF, or index on the same chart
- Hover a bar to read open, high, low, close, and volume
- Volume bars, Bollinger Bands, and RSI 14, each with a short explanation
- A period comparison table, plus an optional compare-as-percent chart
- No accounts, no paid API key, no trading

Comparison overlays are rebased to 100 on the first date shared with the primary symbol. Candlesticks stay in native price. Compare as % puts every selected name on one percent scale from that same start date.

## Data

Bars come from Yahoo Finance’s public chart endpoint. No key is required. Prices are previous-day or delayed, not live. Weekly and monthly candles are aggregated from daily bars.

Some TSXV or renamed listings are missing from Yahoo. Failed lookups are shown on the page.

## Run

```bash
npm install
npm run dev
```

Open http://127.0.0.1:3000
