"use client";

import { useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  TickMarkType,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type MouseEventParams,
  type Time,
} from "lightweight-charts";
import { bollinger, firstSharedDate, indexCloses, percentCloses, rsi, sma } from "@/lib/indicators";
import type { ChartPayload, DailyBar } from "@/lib/yahoo";

export const SMA20_COLOR = "#f0b429";
export const SMA50_COLOR = "#7aa2f7";
export const BAND_COLOR = "#8aa0b5";
export const RSI_COLOR = "#c39bff";
export const OVERLAY_COLORS = ["#ff6bcb", "#2ee6d6", "#c39bff", "#9be15d", "#ff9f43"];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatTick(time: Time, tickMarkType: TickMarkType): string {
  const iso =
    typeof time === "string"
      ? time
      : typeof time === "number"
        ? new Date(time * 1000).toISOString().slice(0, 10)
        : `${time.year}-${String(time.month).padStart(2, "0")}-${String(time.day).padStart(2, "0")}`;
  const [year, month, day] = iso.split("-");
  const monthName = MONTHS[Number(month) - 1] ?? month;
  if (tickMarkType === TickMarkType.Year) return year;
  if (tickMarkType === TickMarkType.Month) return monthName;
  return `${monthName} ${Number(day)}`;
}

function formatPrice(value: number) {
  return value.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatVolume(value: number | null) {
  if (value === null) return "—";
  return value.toLocaleString("en-CA");
}

type HoverState = {
  bar: DailyBar;
  rsi: number | null;
};

type Props = {
  primary: ChartPayload;
  overlays: ChartPayload[];
  showSma20: boolean;
  showSma50: boolean;
  showVolume: boolean;
  showBollinger: boolean;
  showRsi: boolean;
  comparePercent: boolean;
};

export function PriceChart({
  primary,
  overlays,
  showSma20,
  showSma50,
  showVolume,
  showBollinger,
  showRsi,
  comparePercent,
}: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const lastBar = primary.bars[primary.bars.length - 1] ?? null;
  const [hover, setHover] = useState<HoverState | null>(lastBar ? { bar: lastBar, rsi: null } : null);

  useEffect(() => {
    const latest = primary.bars[primary.bars.length - 1];
    setHover(latest ? { bar: latest, rsi: null } : null);
  }, [primary]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const chart = createChart(host, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "#10161d" },
        textColor: "#c5d0da",
        fontFamily: "IBM Plex Sans, Segoe UI, sans-serif",
      },
      grid: {
        vertLines: { color: "#1d2833" },
        horzLines: { color: "#1d2833" },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: "#2a3846" },
      leftPriceScale: { visible: overlays.length > 0 && !comparePercent, borderColor: "#2a3846" },
      timeScale: { borderColor: "#2a3846", timeVisible: false, tickMarkFormatter: formatTick },
    });
    chartRef.current = chart;

    const smaSource = primary.smaBars?.length ? primary.smaBars : primary.bars;
    const visibleFrom = primary.bars[0]?.time;
    const rsiPoints = rsi(smaSource, 14, visibleFrom);
    const rsiByTime = new Map(rsiPoints.map((point) => [point.time, point.value]));
    const barsByTime = new Map(primary.bars.map((bar) => [bar.time, bar]));

    const addLine = (
      data: { time: string; value: number }[],
      color: string,
      title: string,
      scaleId: "left" | "right",
      paneIndex = 0,
      lineStyle: LineStyle = LineStyle.Solid,
    ): ISeriesApi<"Line"> => {
      const series = chart.addSeries(
        LineSeries,
        {
          color,
          lineWidth: 2,
          priceScaleId: scaleId,
          title,
          lastValueVisible: true,
          priceLineVisible: false,
          lineStyle,
        },
        paneIndex,
      );
      series.setData(data.map((point) => ({ time: point.time, value: point.value })));
      return series;
    };

    if (comparePercent) {
      const start = firstSharedDate([primary.bars, ...overlays.map((item) => item.bars)]) ?? primary.bars[0]?.time;
      if (start) {
        addLine(percentCloses(primary.bars, start), "#3dbe8c", primary.symbol, "right");
        overlays.forEach((overlay, index) => {
          addLine(percentCloses(overlay.bars, start), OVERLAY_COLORS[index % OVERLAY_COLORS.length], overlay.symbol, "right");
        });
      }
    } else {
      const candles = chart.addSeries(CandlestickSeries, {
        upColor: "#3dbe8c",
        downColor: "#e06b6b",
        borderVisible: false,
        wickUpColor: "#3dbe8c",
        wickDownColor: "#e06b6b",
        priceScaleId: "right",
      });
      candles.setData(
        primary.bars.map((bar) => ({
          time: bar.time,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
        })),
      );

      if (showSma20) addLine(sma(smaSource, 20, visibleFrom), SMA20_COLOR, "SMA 20", "right");
      if (showSma50) addLine(sma(smaSource, 50, visibleFrom), SMA50_COLOR, "SMA 50", "right");

      if (showBollinger) {
        const bands = bollinger(smaSource, 20, 2, visibleFrom);
        addLine(
          bands.map((point) => ({ time: point.time, value: point.upper })),
          BAND_COLOR,
          "BB upper",
          "right",
          0,
          LineStyle.Dashed,
        );
        addLine(
          bands.map((point) => ({ time: point.time, value: point.lower })),
          BAND_COLOR,
          "BB lower",
          "right",
          0,
          LineStyle.Dashed,
        );
      }

      if (overlays.length > 0) {
        const start = firstSharedDate([primary.bars, ...overlays.map((item) => item.bars)]);
        if (start) {
          overlays.forEach((overlay, index) => {
            addLine(
              indexCloses(overlay.bars, start),
              OVERLAY_COLORS[index % OVERLAY_COLORS.length],
              overlay.symbol,
              "left",
            );
          });
        }
      }
    }

    let nextPane = 1;
    if (showVolume) {
      const volumePane = chart.addPane();
      volumePane.setStretchFactor(0.28);
      const volume = volumePane.addSeries(HistogramSeries, {
        priceFormat: { type: "volume" },
        priceLineVisible: false,
        lastValueVisible: false,
      });
      volume.setData(
        primary.bars.map((bar) => ({
          time: bar.time,
          value: bar.volume ?? 0,
          color: bar.close >= bar.open ? "rgba(61, 190, 140, 0.55)" : "rgba(224, 107, 107, 0.55)",
        })),
      );
      nextPane = 2;
    }

    if (showRsi) {
      const rsiPane = chart.addPane();
      rsiPane.setStretchFactor(0.32);
      const rsiSeries = addLine(rsiPoints, RSI_COLOR, "RSI 14", "right", nextPane);
      rsiSeries.applyOptions({ lastValueVisible: false });
      const guide = rsiPane.addSeries(LineSeries, {
        color: "#5c6b7a",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      if (visibleFrom && primary.bars.length > 1) {
        guide.setData([
          { time: primary.bars[0].time, value: 70 },
          { time: primary.bars[primary.bars.length - 1].time, value: 70 },
        ]);
        const lower = rsiPane.addSeries(LineSeries, {
          color: "#5c6b7a",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        lower.setData([
          { time: primary.bars[0].time, value: 30 },
          { time: primary.bars[primary.bars.length - 1].time, value: 30 },
        ]);
      }
    }

    const panes = chart.panes();
    if (panes[0]) panes[0].setStretchFactor(1);

    const onMove = (param: MouseEventParams<Time>) => {
      if (!param.time) {
        const latest = primary.bars[primary.bars.length - 1];
        setHover(latest ? { bar: latest, rsi: rsiByTime.get(latest.time) ?? null } : null);
        return;
      }
      const time = typeof param.time === "string" ? param.time : null;
      const bar = time ? barsByTime.get(time) : undefined;
      if (!bar) return;
      setHover({ bar, rsi: rsiByTime.get(bar.time) ?? null });
    };
    chart.subscribeCrosshairMove(onMove);
    chart.timeScale().fitContent();

    const latest = primary.bars[primary.bars.length - 1];
    if (latest) setHover({ bar: latest, rsi: rsiByTime.get(latest.time) ?? null });

    return () => {
      chart.unsubscribeCrosshairMove(onMove);
      chart.remove();
      chartRef.current = null;
    };
  }, [primary, overlays, showSma20, showSma50, showVolume, showBollinger, showRsi, comparePercent]);

  const tall = showVolume || showRsi;

  return (
    <div>
      {hover && (
        <p className="ohlc-readout">
          <span>{hover.bar.time}</span>
          <span>O {formatPrice(hover.bar.open)}</span>
          <span>H {formatPrice(hover.bar.high)}</span>
          <span>L {formatPrice(hover.bar.low)}</span>
          <span>C {formatPrice(hover.bar.close)}</span>
          <span>Vol {formatVolume(hover.bar.volume)}</span>
          {showRsi && <span>RSI {hover.rsi === null ? "—" : hover.rsi.toFixed(1)}</span>}
        </p>
      )}
      <div ref={hostRef} className={tall ? "chart-host tall" : "chart-host"} />
    </div>
  );
}
