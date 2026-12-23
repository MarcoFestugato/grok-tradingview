"use client";

import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineSeries,
  TickMarkType,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type Time,
} from "lightweight-charts";
import { firstSharedDate, indexCloses, sma } from "@/lib/indicators";
import type { ChartPayload } from "@/lib/yahoo";

export const SMA20_COLOR = "#f0b429";
export const SMA50_COLOR = "#7aa2f7";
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

type Props = {
  primary: ChartPayload;
  overlays: ChartPayload[];
  showSma20: boolean;
  showSma50: boolean;
};

export function PriceChart({ primary, overlays, showSma20, showSma50 }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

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
      leftPriceScale: { visible: overlays.length > 0, borderColor: "#2a3846" },
      timeScale: { borderColor: "#2a3846", timeVisible: false, tickMarkFormatter: formatTick },
    });
    chartRef.current = chart;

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

    const addLine = (
      data: { time: string; value: number }[],
      color: string,
      title: string,
      scaleId: "left" | "right",
    ): ISeriesApi<"Line"> => {
      const series = chart.addSeries(LineSeries, {
        color,
        lineWidth: 2,
        priceScaleId: scaleId,
        title,
        lastValueVisible: true,
        priceLineVisible: false,
      });
      series.setData(data.map((point) => ({ time: point.time, value: point.value })));
      return series;
    };

    const smaSource = primary.smaBars?.length ? primary.smaBars : primary.bars;
    const visibleFrom = primary.bars[0]?.time;
    if (showSma20) addLine(sma(smaSource, 20, visibleFrom), SMA20_COLOR, "SMA 20", "right");
    if (showSma50) addLine(sma(smaSource, 50, visibleFrom), SMA50_COLOR, "SMA 50", "right");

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

    chart.timeScale().fitContent();

    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, [primary, overlays, showSma20, showSma50]);

  return <div ref={hostRef} className="chart-host" />;
}
