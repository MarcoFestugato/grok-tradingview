import type { DailyBar } from "./yahoo";

export type LinePoint = { time: string; value: number };

export function sma(bars: DailyBar[], period: number, visibleFrom?: string): LinePoint[] {
  const points: LinePoint[] = [];
  let sum = 0;
  for (let i = 0; i < bars.length; i += 1) {
    sum += bars[i].close;
    if (i >= period) sum -= bars[i - period].close;
    if (i >= period - 1) {
      if (!visibleFrom || bars[i].time >= visibleFrom) {
        points.push({ time: bars[i].time, value: sum / period });
      }
    }
  }
  return points;
}

export function firstSharedDate(series: DailyBar[][]): string | null {
  if (series.length === 0) return null;
  const sets = series.map((bars) => new Set(bars.map((bar) => bar.time)));
  for (const bar of series[0]) {
    if (sets.every((set) => set.has(bar.time))) return bar.time;
  }
  return series[0][0]?.time ?? null;
}

export function indexCloses(bars: DailyBar[], startDate: string): LinePoint[] {
  const start = bars.find((bar) => bar.time >= startDate);
  if (!start || start.close === 0) return [];
  return bars
    .filter((bar) => bar.time >= start.time)
    .map((bar) => ({ time: bar.time, value: (bar.close / start.close) * 100 }));
}

export function percentCloses(bars: DailyBar[], startDate: string): LinePoint[] {
  return indexCloses(bars, startDate).map((point) => ({ time: point.time, value: point.value - 100 }));
}

export type BandPoint = { time: string; upper: number; middle: number; lower: number };

export function bollinger(bars: DailyBar[], period = 20, width = 2, visibleFrom?: string): BandPoint[] {
  const points: BandPoint[] = [];
  for (let i = period - 1; i < bars.length; i += 1) {
    const window = bars.slice(i - period + 1, i + 1);
    const middle = window.reduce((sum, bar) => sum + bar.close, 0) / period;
    const variance = window.reduce((sum, bar) => sum + (bar.close - middle) ** 2, 0) / period;
    const deviation = Math.sqrt(variance);
    if (!visibleFrom || bars[i].time >= visibleFrom) {
      points.push({
        time: bars[i].time,
        middle,
        upper: middle + width * deviation,
        lower: middle - width * deviation,
      });
    }
  }
  return points;
}

export function rsi(bars: DailyBar[], period = 14, visibleFrom?: string): LinePoint[] {
  if (bars.length <= period) return [];
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i += 1) {
    const change = bars[i].close - bars[i - 1].close;
    if (change >= 0) gain += change;
    else loss -= change;
  }
  gain /= period;
  loss /= period;

  const points: LinePoint[] = [];
  const push = (index: number) => {
    const value = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
    if (!visibleFrom || bars[index].time >= visibleFrom) {
      points.push({ time: bars[index].time, value });
    }
  };
  push(period);

  for (let i = period + 1; i < bars.length; i += 1) {
    const change = bars[i].close - bars[i - 1].close;
    const up = change > 0 ? change : 0;
    const down = change < 0 ? -change : 0;
    gain = (gain * (period - 1) + up) / period;
    loss = (loss * (period - 1) + down) / period;
    push(i);
  }
  return points;
}

export function periodHighLow(bars: DailyBar[]): { high: number; low: number } | null {
  if (bars.length === 0) return null;
  return {
    high: Math.max(...bars.map((bar) => bar.high)),
    low: Math.min(...bars.map((bar) => bar.low)),
  };
}
