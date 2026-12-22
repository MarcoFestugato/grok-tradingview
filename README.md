# Stock Compare

A simple browser page for looking up and comparing delayed daily stock data. Focus is Canadian listings on the TSX (`.TO`) and TSXV (`.V`), mining names, gold ETFs, and indexes such as the S&P 500.

## What it does

- Candlestick chart for one symbol
- Toggle SMA 20 and SMA 50
- Overlay another company, ETF, or index on the same chart
- No accounts, no paid API key, no trading

Comparison overlays are rebased to 100 on the first date shared with the primary symbol. Candlesticks stay in native price.

## Data

Daily bars come from Yahoo Finance’s public chart endpoint. No key is required. Prices are previous-day or delayed, not live.

Some TSXV or renamed listings are missing from Yahoo. Failed lookups are shown on the page.

## Run

```bash
npm install
npm run dev
```

Open http://127.0.0.1:3000
